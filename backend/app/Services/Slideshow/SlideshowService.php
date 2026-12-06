<?php

namespace App\Services\Slideshow;

use App\Jobs\OptimizeSlideVideo;
use App\Models\AllowedFileType;
use App\Models\MediaFile;
use App\Models\Slide;
use App\Models\User;
use App\Services\Media\MediaLibraryService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Ciclo de vida de los slides: alta (subida o importacion desde la galeria),
 * orden y baja con limpieza de archivos.
 *
 * Cada slide tiene su propio directorio `slides/{uuid}/` en el disco publico,
 * de modo que borrarlo es borrar una carpeta y nunca quedan derivados
 * huerfanos de una version anterior.
 */
class SlideshowService
{
    public function __construct(
        private readonly SlideImageOptimizer $images,
        private readonly SlideVideoOptimizer $videos,
        private readonly MediaLibraryService $library,
    ) {}

    /**
     * @param  array<string, mixed>  $attributes  campos de presentacion ya validados
     *
     * @throws ValidationException
     */
    public function createFromUpload(UploadedFile $file, User $actor, array $attributes = []): Slide
    {
        $extension = strtolower($file->getClientOriginalExtension());
        $mime = strtolower((string) $file->getMimeType());

        if (in_array($extension, config('slideshow.image_extensions'), true) && str_starts_with($mime, 'image/')) {
            return $this->createImage($file->getRealPath(), $file->getClientOriginalName(), (int) $file->getSize(), $actor, $attributes);
        }

        if (in_array($extension, config('slideshow.video_extensions'), true) && str_starts_with($mime, 'video/')) {
            return $this->createVideo($file, $extension, $mime, $actor, $attributes);
        }

        throw ValidationException::withMessages([
            'file' => 'Formato no soportado. Imagenes: JPG, PNG o WebP. Videos: MP4, WebM o MOV.',
        ]);
    }

    /**
     * Copia una imagen de la Biblioteca de Medios (Google Drive) al disco
     * local y la optimiza. El acceso queda auditado en la bitacora de medios.
     */
    public function createFromGallery(MediaFile $media, User $actor, array $attributes = []): Slide
    {
        if ($media->category !== AllowedFileType::CATEGORY_IMAGE || ! str_starts_with((string) $media->mime_type, 'image/')) {
            throw ValidationException::withMessages([
                'media_file_id' => 'Solo se pueden importar imagenes de la galeria.',
            ]);
        }

        if (! $media->is_active) {
            throw ValidationException::withMessages([
                'media_file_id' => 'El archivo esta archivado en la galeria.',
            ]);
        }

        $contents = $this->library->fetchContents($media, $actor, false);

        $tmp = tempnam(sys_get_temp_dir(), 'slide_');
        file_put_contents($tmp, $contents);

        try {
            return $this->createImage(
                $tmp,
                $media->original_name ?: ($media->name.'.'.$media->extension),
                strlen($contents),
                $actor,
                ['name' => $attributes['name'] ?? $media->name] + $attributes,
            );
        } finally {
            @unlink($tmp);
        }
    }

    /**
     * Fija el orden del carrusel. Los ids que no se envian conservan su orden
     * relativo y quedan al final.
     *
     * @param  array<int, string>  $ids
     */
    public function reorder(array $ids): void
    {
        DB::transaction(function () use ($ids) {
            $position = 0;
            foreach ($ids as $id) {
                Slide::whereKey($id)->update(['sort_order' => ++$position]);
            }

            Slide::whereNotIn('id', $ids)->ordered()->get(['id'])->each(
                fn (Slide $slide) => Slide::whereKey($slide->id)->update(['sort_order' => ++$position])
            );
        });
    }

    public function delete(Slide $slide): void
    {
        $directory = $this->directoryOf($slide);

        $slide->delete();

        $disk = Storage::disk(Slide::DISK);
        if ($directory !== null) {
            $disk->deleteDirectory($directory);
        } else {
            $disk->delete($slide->storedPaths());
        }
    }

    private function createImage(string $sourceFile, string $originalName, int $originalSize, User $actor, array $attributes): Slide
    {
        $id = (string) Str::uuid();
        $directory = 'slides/'.$id;

        try {
            $result = $this->images->optimize($sourceFile, $directory);
        } catch (Throwable $e) {
            Storage::disk(Slide::DISK)->deleteDirectory($directory);

            throw ValidationException::withMessages(['file' => $e->getMessage()]);
        }

        try {
            return Slide::forceCreate([
                ...$this->presentation($attributes, $originalName),
                'id' => $id,
                'media_type' => Slide::TYPE_IMAGE,
                'status' => Slide::STATUS_READY,
                'original_name' => $originalName,
                'original_size_bytes' => $originalSize,
                ...$result,
                'sort_order' => $this->nextSortOrder(),
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ]);
        } catch (Throwable $e) {
            Storage::disk(Slide::DISK)->deleteDirectory($directory);

            throw $e;
        }
    }

    private function createVideo(UploadedFile $file, string $extension, string $mime, User $actor, array $attributes): Slide
    {
        $canOptimize = $this->videos->available();
        $browserPlayable = in_array($mime, ['video/mp4', 'video/webm'], true);

        if (! $canOptimize && ! $browserPlayable) {
            throw ValidationException::withMessages([
                'file' => 'Este servidor no puede convertir videos MOV. Sube el video en formato MP4 (H.264) o WebM.',
            ]);
        }

        $id = (string) Str::uuid();
        $directory = 'slides/'.$id;
        $path = $file->storeAs($directory, 'source.'.$extension, Slide::DISK);

        $slide = Slide::forceCreate([
            ...$this->presentation($attributes, $file->getClientOriginalName()),
            'id' => $id,
            'media_type' => Slide::TYPE_VIDEO,
            'status' => $canOptimize ? Slide::STATUS_PROCESSING : Slide::STATUS_READY,
            'path' => $path,
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $mime,
            'size_bytes' => (int) $file->getSize(),
            'original_size_bytes' => (int) $file->getSize(),
            'sort_order' => $this->nextSortOrder(),
            'created_by' => $actor->id,
            'updated_by' => $actor->id,
        ]);

        if ($canOptimize) {
            OptimizeSlideVideo::dispatch($slide->id);
        }

        return $slide->fresh();
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function presentation(array $attributes, string $originalName): array
    {
        $name = trim((string) ($attributes['name'] ?? ''));

        return [
            ...$attributes,
            'name' => $name !== '' ? $name : Str::limit(pathinfo($originalName, PATHINFO_FILENAME), 120, ''),
        ];
    }

    private function nextSortOrder(): int
    {
        return ((int) Slide::max('sort_order')) + 1;
    }

    private function directoryOf(Slide $slide): ?string
    {
        $expected = 'slides/'.$slide->id;

        return str_starts_with((string) $slide->path, $expected.'/') ? $expected : null;
    }
}
