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

            // Encuadre en % de la imagen: los cuatro juntos, o los cuatro null.
            'crop_x' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:100', 'required_with:crop_y,crop_w,crop_h'],
            'crop_y' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:100', 'required_with:crop_x,crop_w,crop_h'],
            'crop_w' => ['sometimes', 'nullable', 'numeric', 'min:1', 'max:100', 'required_with:crop_x,crop_y,crop_h'],
            'crop_h' => ['sometimes', 'nullable', 'numeric', 'min:1', 'max:100', 'required_with:crop_x,crop_y,crop_w'],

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

    /**
     * El rectangulo debe caber dentro de la imagen (con medio punto de
     * tolerancia por redondeo del navegador).
     *
     * @return array<int, callable>
     */
    public static function after(): array
    {
        return [function (\Illuminate\Validation\Validator $validator) {
            $data = $validator->getData();
            if (! isset($data['crop_w'], $data['crop_h']) || $validator->errors()->hasAny(['crop_x', 'crop_y', 'crop_w', 'crop_h'])) {
                return;
            }

            if ((float) ($data['crop_x'] ?? 0) + (float) $data['crop_w'] > 100.5
                || (float) ($data['crop_y'] ?? 0) + (float) $data['crop_h'] > 100.5) {
                $validator->errors()->add('crop_w', 'El encuadre se sale de la imagen.');
            }
        }];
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
