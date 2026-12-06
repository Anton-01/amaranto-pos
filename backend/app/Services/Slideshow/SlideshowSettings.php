<?php

namespace App\Services\Slideshow;

use App\Models\GlobalSetting;

/**
 * Configuracion global del carrusel, guardada en `global_settings` bajo la
 * clave `slideshow`. Los valores ausentes caen a DEFAULTS, de modo que una
 * instalacion nueva funciona sin sembrar nada.
 */
class SlideshowSettings
{
    public const KEY = 'slideshow';

    public const TRANSITIONS = ['fade', 'slide', 'zoom', 'none'];

    public const DEFAULTS = [
        // Segundos en pantalla de cada imagen sin duracion propia.
        'default_duration' => 8,
        'transition' => 'fade',
        'transition_ms' => 900,
        // Acercamiento lento sobre las imagenes ("Ken Burns").
        'ken_burns' => true,
        'show_progress' => true,
        'background_color' => '#000000',
        // Cada cuantos segundos la TV pregunta si hubo cambios.
        'refresh_seconds' => 60,
    ];

    /** @return array<string, mixed> */
    public function all(): array
    {
        $stored = GlobalSetting::where('key', self::KEY)->value('value');

        return array_merge(self::DEFAULTS, array_intersect_key(is_array($stored) ? $stored : [], self::DEFAULTS));
    }

    /**
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    public function update(array $values, ?string $userId): array
    {
        $merged = array_merge($this->all(), array_intersect_key($values, self::DEFAULTS));

        GlobalSetting::updateOrCreate(
            ['key' => self::KEY],
            ['value' => $merged, 'updated_by' => $userId],
        );

        return $merged;
    }
}
