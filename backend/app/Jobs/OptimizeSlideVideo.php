<?php

namespace App\Jobs;

use App\Models\Slide;
use App\Services\Slideshow\SlideVideoOptimizer;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/**
 * Transcodificacion de un video del carrusel en segundo plano.
 *
 * Un video de un minuto puede tardar decenas de segundos en ffmpeg: hacerlo
 * dentro de la peticion agotaria el timeout del proxy. El slide nace en
 * `processing` (la TV lo ignora) y pasa a `ready` cuando termina.
 */
class OptimizeSlideVideo implements ShouldQueue
{
    use Queueable;

    /** Un solo intento: reintentar una transcodificacion fallida rara vez cambia el resultado. */
    public int $tries = 1;

    /** Prevalece sobre el `--timeout=90` del worker. */
    public int $timeout = 900;

    public function __construct(public readonly string $slideId) {}

    public function handle(SlideVideoOptimizer $optimizer): void
    {
        $slide = Slide::find($this->slideId);

        // Borrado mientras esperaba en la cola.
        if (! $slide || $slide->status !== Slide::STATUS_PROCESSING) {
            return;
        }

        $optimizer->process($slide);
    }

    public function failed(?Throwable $e): void
    {
        Slide::whereKey($this->slideId)
            ->where('status', Slide::STATUS_PROCESSING)
            ->update([
                'status' => Slide::STATUS_FAILED,
                'processing_error' => mb_substr((string) $e?->getMessage(), 0, 250) ?: 'Fallo al optimizar el video.',
            ]);
    }
}
