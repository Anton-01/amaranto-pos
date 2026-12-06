<?php

namespace App\Http\Controllers\Slideshow;

use App\Http\Controllers\Controller;
use App\Models\Slide;
use App\Services\Slideshow\SlideshowSettings;
use Illuminate\Http\JsonResponse;

/**
 * Lo que consume la TV: la unica lectura publica (sin sesion) del modulo.
 *
 * Proyecta SOLO lo que la pantalla dibuja: ni nombres internos, ni autores,
 * ni tamanos. `version` es una huella del contenido para que la TV, que
 * pregunta cada minuto, solo reconstruya el carrusel cuando algo cambio.
 */
class PublicSlideshowController extends Controller
{
    public function __invoke(SlideshowSettings $settings): JsonResponse
    {
        $slides = Slide::query()->showable()->ordered()->get()->map(fn (Slide $s) => [
            'id' => $s->id,
            'type' => $s->media_type,
            'url' => $s->url,
            'webp_url' => $s->webp_url,
            'poster_url' => $s->poster_url,
            'width' => $s->width,
            'height' => $s->height,
            'duration_seconds' => $s->duration_seconds,
            'fit' => $s->fit,
            'crop' => $s->crop(),
            'overlay' => [
                'mode' => $s->overlay_mode,
                'size' => $s->overlay_size,
                'color' => $s->overlay_color,
                'opacity' => $s->overlay_opacity,
                'gradient' => $s->overlay_gradient,
            ],
            'text' => [
                'title' => $s->title,
                'subtitle' => $s->subtitle,
                'badge' => $s->badge,
                'position' => $s->text_position,
                'color' => $s->text_color,
                'size' => $s->text_size,
            ],
            'ends_at' => $s->ends_at?->toIso8601String(),
        ])->values();

        $config = $settings->all();

        return response()->json([
            'status' => 'success',
            'data' => [
                'slides' => $slides,
                'settings' => $config,
                'version' => md5(json_encode([$slides, $config])),
            ],
        ])->header('Cache-Control', 'no-store');
    }
}
