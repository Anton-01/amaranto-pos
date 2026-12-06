<?php

namespace App\Http\Requests\Slideshow;

use Illuminate\Foundation\Http\FormRequest;

class ImportGallerySlideRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function after(): array
    {
        return SlidePresentationRules::after();
    }

    public function rules(): array
    {
        return [
            'media_file_id' => ['required', 'uuid', 'exists:media_files,id'],
            ...SlidePresentationRules::rules(),
        ];
    }

    public function messages(): array
    {
        return [
            'media_file_id.required' => 'Selecciona una imagen de la galeria.',
            'media_file_id.exists' => 'La imagen seleccionada ya no existe en la galeria.',
            ...SlidePresentationRules::messages(),
        ];
    }
}
