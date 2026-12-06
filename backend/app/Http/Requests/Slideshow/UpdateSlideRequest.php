<?php

namespace App\Http\Requests\Slideshow;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSlideRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return SlidePresentationRules::rules();
    }

    public function messages(): array
    {
        return SlidePresentationRules::messages();
    }
}
