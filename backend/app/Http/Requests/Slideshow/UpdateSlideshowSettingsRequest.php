<?php

namespace App\Http\Requests\Slideshow;

use App\Services\Slideshow\SlideshowSettings;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSlideshowSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'default_duration' => ['sometimes', 'integer', 'min:2', 'max:600'],
            'transition' => ['sometimes', Rule::in(SlideshowSettings::TRANSITIONS)],
            'transition_ms' => ['sometimes', 'integer', 'min:0', 'max:5000'],
            'ken_burns' => ['sometimes', 'boolean'],
            'show_progress' => ['sometimes', 'boolean'],
            'background_color' => ['sometimes', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'refresh_seconds' => ['sometimes', 'integer', 'min:15', 'max:3600'],
        ];
    }
}
