<?php

namespace App\Http\Requests\Slideshow;

use Illuminate\Foundation\Http\FormRequest;

class StoreSlideRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function after(): array
    {
        return SlidePresentationRules::after();
    }

    /**
     * El techo de tamano se aplica por tipo: una imagen de 150 MB es un error
     * del usuario, un video de 150 MB no.
     */
    public function rules(): array
    {
        $imageExt = config('slideshow.image_extensions');
        $isImage = in_array(strtolower((string) $this->file('file')?->getClientOriginalExtension()), $imageExt, true);
        $maxKb = $isImage ? (int) config('slideshow.max_image_kb') : (int) config('slideshow.max_video_kb');

        return [
            'file' => ['required', 'file', 'max:'.$maxKb],
            ...SlidePresentationRules::rules(),
        ];
    }

    public function messages(): array
    {
        $imageExt = config('slideshow.image_extensions');
        $isImage = in_array(strtolower((string) $this->file('file')?->getClientOriginalExtension()), $imageExt, true);
        $maxMb = round(($isImage ? config('slideshow.max_image_kb') : config('slideshow.max_video_kb')) / 1024);

        return [
            'file.required' => 'Selecciona una imagen o un video.',
            'file.uploaded' => 'El archivo no pudo subirse. Verifica que no exceda el limite del servidor.',
            'file.max' => "El archivo supera el maximo permitido ({$maxMb} MB).",
            ...SlidePresentationRules::messages(),
        ];
    }

    /** Los campos vienen como texto en multipart: "true"/"1" -> booleanos. */
    protected function prepareForValidation(): void
    {
        foreach (['overlay_gradient', 'is_active'] as $field) {
            if ($this->has($field)) {
                $this->merge([$field => filter_var($this->input($field), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE)]);
            }
        }
    }
}
