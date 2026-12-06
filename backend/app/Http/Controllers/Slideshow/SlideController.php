<?php

namespace App\Http\Controllers\Slideshow;

use App\Exceptions\Media\DriveCredentialsMissingException;
use App\Exceptions\Media\GoogleDriveException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Slideshow\ImportGallerySlideRequest;
use App\Http\Requests\Slideshow\StoreSlideRequest;
use App\Http\Requests\Slideshow\UpdateSlideRequest;
use App\Http\Requests\Slideshow\UpdateSlideshowSettingsRequest;
use App\Models\MediaFile;
use App\Models\Slide;
use App\Services\Slideshow\SlideshowService;
use App\Services\Slideshow\SlideshowSettings;
use App\Services\Slideshow\SlideVideoOptimizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/**
 * Administracion del carrusel multimedia de la pantalla publica.
 */
class SlideController extends Controller
{
    public function __construct(
        private readonly SlideshowService $slideshow,
        private readonly SlideshowSettings $settings,
    ) {}

    public function index(SlideVideoOptimizer $videos): JsonResponse
    {
        $slides = Slide::query()
            ->with('createdByUser:id,name')
            ->ordered()
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => $slides,
            'metadata' => [
                'settings' => $this->settings->all(),
                'limits' => [
                    'max_image_mb' => round(config('slideshow.max_image_kb') / 1024),
                    'max_video_mb' => round(config('slideshow.max_video_kb') / 1024),
                    'image_extensions' => config('slideshow.image_extensions'),
                    'video_extensions' => config('slideshow.video_extensions'),
                    'video_optimization' => $videos->available(),
                    'recommended_resolution' => Slide::MIN_RECOMMENDED_WIDTH.'×'.Slide::MIN_RECOMMENDED_HEIGHT,
                ],
            ],
        ]);
    }

    public function show(Slide $slide): JsonResponse
    {
        return response()->json(['status' => 'success', 'data' => $slide]);
    }

    public function store(StoreSlideRequest $request): JsonResponse
    {
        $slide = $this->slideshow->createFromUpload(
            $request->file('file'),
            $request->user(),
            Arr::except($request->validated(), ['file']),
        );

        return response()->json([
            'status' => 'success',
            'data' => $slide,
            'metadata' => [
                'message' => $slide->status === Slide::STATUS_PROCESSING
                    ? 'Video recibido. Se esta optimizando y aparecera en la pantalla al terminar.'
                    : 'Slide agregado al carrusel.',
            ],
        ], 201);
    }

    public function importFromGallery(ImportGallerySlideRequest $request): JsonResponse
    {
        $media = MediaFile::findOrFail($request->input('media_file_id'));

        try {
            $slide = $this->slideshow->createFromGallery(
                $media,
                $request->user(),
                Arr::except($request->validated(), ['media_file_id']),
            );
        } catch (DriveCredentialsMissingException $e) {
            return response()->json([
                'status' => 'error',
                'code' => DriveCredentialsMissingException::ERROR_CODE,
                'message' => $e->getMessage(),
            ], 503);
        } catch (GoogleDriveException $e) {
            return response()->json([
                'status' => 'error',
                'code' => GoogleDriveException::ERROR_CODE,
                'message' => $e->getMessage(),
            ], 502);
        }

        return response()->json([
            'status' => 'success',
            'data' => $slide,
            'metadata' => ['message' => 'Imagen importada desde la galeria y optimizada.'],
        ], 201);
    }

    public function update(UpdateSlideRequest $request, Slide $slide): JsonResponse
    {
        $slide->update([...$request->validated(), 'updated_by' => $request->user()->id]);

        return response()->json([
            'status' => 'success',
            'data' => $slide->fresh(),
            'metadata' => ['message' => 'Slide actualizado.'],
        ]);
    }

    public function toggleStatus(Request $request, Slide $slide): JsonResponse
    {
        $slide->update(['is_active' => ! $slide->is_active, 'updated_by' => $request->user()->id]);

        return response()->json([
            'status' => 'success',
            'data' => $slide,
            'metadata' => ['message' => $slide->is_active ? 'Slide visible en la pantalla.' : 'Slide oculto de la pantalla.'],
        ]);
    }

    public function reorder(Request $request): JsonResponse
    {
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['uuid', 'distinct', 'exists:slides,id'],
        ]);

        $this->slideshow->reorder($data['ids']);

        return response()->json([
            'status' => 'success',
            'data' => Slide::ordered()->get(),
            'metadata' => ['message' => 'Orden actualizado.'],
        ]);
    }

    public function destroy(Slide $slide): JsonResponse
    {
        $this->slideshow->delete($slide);

        return response()->json([
            'status' => 'success',
            'metadata' => ['message' => 'Slide eliminado y sus archivos borrados del servidor.'],
        ]);
    }

    public function settings(): JsonResponse
    {
        return response()->json(['status' => 'success', 'data' => $this->settings->all()]);
    }

    public function updateSettings(UpdateSlideshowSettingsRequest $request): JsonResponse
    {
        return response()->json([
            'status' => 'success',
            'data' => $this->settings->update($request->validated(), $request->user()->id),
            'metadata' => ['message' => 'Configuracion de la pantalla guardada.'],
        ]);
    }
}
