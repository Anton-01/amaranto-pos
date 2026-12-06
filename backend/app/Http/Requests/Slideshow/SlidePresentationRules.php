<?php

namespace App\Http\Requests\Slideshow;

use App\Models\Slide;
use Illuminate\Validation\Rule;

/**
 * Reglas de los campos de presentacion de un slide (capa, texto, tiempos),
 * compartidas por el alta y la edicion para que no puedan divergir.
 */
final class SlidePresentationRules
{
    /** @return array<string, mixed> */
    public static function rules(): array
    {
        $hex = 'regex:/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/';

        return [
            'name' => ['sometimes', 'nullable', 'string', 'max:120'],
            'duration_seconds' => ['sometimes', 'nullable', 'integer', 'min:2', 'max:600'],
            'fit' => ['sometimes', Rule::in(Slide::FITS)],

            'overlay_mode' => ['sometimes', Rule::in(Slide::OVERLAY_MODES)],
            'overlay_size' => ['sometimes', 'integer', 'min:5', 'max:100'],
            'overlay_color' => ['sometimes', 'string', $hex],
            'overlay_opacity' => ['sometimes', 'integer', 'min:0', 'max:100'],
            'overlay_gradient' => ['sometimes', 'boolean'],

            'title' => ['sometimes', 'nullable', 'string', 'max:150'],
            'subtitle' => ['sometimes', 'nullable', 'string', 'max:300'],
            'badge' => ['sometimes', 'nullable', 'string', 'max:60'],
            'text_position' => ['sometimes', Rule::in(Slide::TEXT_POSITIONS)],
            'text_color' => ['sometimes', 'string', $hex],
            'text_size' => ['sometimes', Rule::in(Slide::TEXT_SIZES)],

            'is_active' => ['sometimes', 'boolean'],
            'starts_at' => ['sometimes', 'nullable', 'date'],
            // Solo se compara contra el inicio cuando este viene en la peticion.
            'ends_at' => [
                'sometimes', 'nullable', 'date',
                Rule::when(fn ($input) => filled($input->starts_at ?? null), 'after:starts_at'),
            ],
        ];
    }

    /** @return array<string, string> */
    public static function messages(): array
    {
        return [
            'duration_seconds.min' => 'La duracion minima es de 2 segundos.',
            'duration_seconds.max' => 'La duracion maxima es de 10 minutos.',
            'overlay_size.min' => 'La franja debe cubrir al menos el 5% de la pantalla.',
            'overlay_color.regex' => 'El color de la capa debe ser hexadecimal (#000000).',
            'text_color.regex' => 'El color del texto debe ser hexadecimal (#FFFFFF).',
            'ends_at.after' => 'La fecha de fin debe ser posterior a la de inicio.',
        ];
    }
}
