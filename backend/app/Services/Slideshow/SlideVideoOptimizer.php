<?php

namespace App\Services\Slideshow;

use App\Models\Slide;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

/**
 * Optimiza un video para reproducirse en bucle en la TV.
 *
 * Salida: MP4 H.264 (perfil High, yuv420p) a un maximo de 1080p, con
 * `+faststart` para que arranque sin descargar el archivo completo, y SIN pista
 * de audio — los navegadores solo permiten autoplay silenciado, asi que el
 * audio era peso muerto. Ademas se extrae un poster (primer segundo) que se
 * muestra mientras el video carga y sirve de miniatura en el panel.
 *
 * Todo depende de ffmpeg. Si el binario no esta instalado el video se publica
 * tal cual se subio (solo MP4/WebM, que cualquier TV reproduce).
 */
class SlideVideoOptimizer
{
    private static ?bool $available = null;

    public function __construct(private readonly SlideImageOptimizer $images) {}

    public function available(): bool
    {
        if (self::$available !== null) {
            return self::$available;
        }

        try {
            self::$available = Process::timeout(10)
                ->run([config('slideshow.video.ffmpeg'), '-version'])
                ->successful()
                && Process::timeout(10)
                    ->run([config('slideshow.video.ffprobe'), '-version'])
                    ->successful();
        } catch (Throwable) {
            self::$available = false;
        }

        return self::$available;
    }

    /** Permite a las pruebas simular un servidor sin ffmpeg. */
    public static function forceAvailability(?bool $available): void
    {
        self::$available = $available;
    }

    /**
     * Procesa el video del slide y actualiza sus columnas.
     *
     * Si la transcodificacion falla pero el original es reproducible por un
     * navegador (MP4/WebM), el slide se publica con el original y el error se
     * conserva como advertencia: es mejor ver el video pesado que no verlo.
     */
    public function process(Slide $slide): void
    {
        $disk = Storage::disk(Slide::DISK);
        $source = $disk->path($slide->path);
        $directory = dirname($slide->path);
        $tmpOutput = null;

        try {
            $probe = $this->probe($source);

            $outputPath = $directory.'/video.mp4';
            $output = $disk->path($outputPath);
            $tmpOutput = $output.'.tmp.mp4';

            $maxHeight = (int) config('slideshow.video.max_height', 1080);

            $result = Process::timeout((int) config('slideshow.video.timeout', 900))->run([
                config('slideshow.video.ffmpeg'), '-y', '-hide_banner', '-loglevel', 'error',
                '-i', $source,
                '-map', '0:v:0',
                // Nunca agranda; mantiene ancho par (requisito de yuv420p).
                '-vf', "scale=-2:'min({$maxHeight},ih)':flags=lanczos",
                '-c:v', 'libx264',
                '-preset', (string) config('slideshow.video.preset', 'veryfast'),
                '-crf', (string) config('slideshow.video.crf', 23),
                '-profile:v', 'high',
                '-pix_fmt', 'yuv420p',
                '-movflags', '+faststart',
                '-an',
                $tmpOutput,
            ]);

            if (! $result->successful() || ! is_file($tmpOutput)) {
                throw new RuntimeException('ffmpeg no pudo optimizar el video: '.trim($result->errorOutput()));
            }

            rename($tmpOutput, $output);

            $posterPath = $directory.'/poster.jpg';
            $this->extractPoster($output, $disk->path($posterPath), $probe['duration']);

            $thumbPath = $directory.'/thumb.jpg';
            $this->images->thumbnail($disk->path($posterPath), $thumbPath);

            $final = $this->probe($output);

            if ($outputPath !== $slide->path) {
                $disk->delete($slide->path);
            }

            $slide->update([
                'path' => $outputPath,
                'poster_path' => $posterPath,
                'thumbnail_path' => $thumbPath,
                'mime_type' => 'video/mp4',
                'size_bytes' => (int) filesize($output),
                'width' => $final['width'],
                'height' => $final['height'],
                'media_duration' => $final['duration'],
                'status' => Slide::STATUS_READY,
                'processing_error' => null,
            ]);
        } catch (Throwable $e) {
            Log::warning('No se pudo optimizar el video de un slide.', [
                'slide_id' => $slide->id,
                'error' => $e->getMessage(),
            ]);

            if ($tmpOutput !== null && is_file($tmpOutput)) {
                @unlink($tmpOutput);
            }

            $playable = in_array($slide->mime_type, ['video/mp4', 'video/webm'], true);

            $slide->update([
                'status' => $playable ? Slide::STATUS_READY : Slide::STATUS_FAILED,
                'processing_error' => mb_substr(
                    ($playable ? 'Se publico el video original sin optimizar. ' : '').$e->getMessage(),
                    0,
                    250,
                ),
            ]);
        }
    }

    /**
     * @return array{width: ?int, height: ?int, duration: ?float}
     */
    public function probe(string $file): array
    {
        $result = Process::timeout(30)->run([
            config('slideshow.video.ffprobe'), '-v', 'error',
            '-select_streams', 'v:0',
            '-show_entries', 'stream=width,height:format=duration',
            '-of', 'json',
            $file,
        ]);

        if (! $result->successful()) {
            throw new RuntimeException('El archivo no es un video valido o esta danado.');
        }

        $data = json_decode($result->output(), true) ?: [];
        $stream = $data['streams'][0] ?? null;

        if (! $stream) {
            throw new RuntimeException('El archivo no contiene una pista de video.');
        }

        $duration = isset($data['format']['duration']) ? round((float) $data['format']['duration'], 2) : null;

        return [
            'width' => isset($stream['width']) ? (int) $stream['width'] : null,
            'height' => isset($stream['height']) ? (int) $stream['height'] : null,
            'duration' => $duration,
        ];
    }

    private function extractPoster(string $video, string $target, ?float $duration): void
    {
        // Primer segundo (o la mitad de un clip muy corto): evita el cuadro
        // negro de fundido con el que empiezan muchos videos.
        $at = $duration !== null ? min(1.0, $duration / 2) : 0.0;

        $result = Process::timeout(60)->run([
            config('slideshow.video.ffmpeg'), '-y', '-hide_banner', '-loglevel', 'error',
            '-ss', number_format($at, 2, '.', ''),
            '-i', $video,
            '-frames:v', '1',
            '-q:v', '3',
            $target,
        ]);

        if (! $result->successful() || ! is_file($target)) {
            throw new RuntimeException('No se pudo extraer el poster del video.');
        }
    }
}
