<?php

namespace App\Models;

use App\Support\Timezone;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Un elemento del carrusel multimedia de la pantalla publica (TV del comedor).
 *
 * Los archivos viven en el disco `public`; la tabla guarda sus rutas y las
 * URLs se resuelven al serializar, para que el dominio de cada entorno sea el
 * correcto sin migrar datos.
 */
class Slide extends Model
{
    use HasUuids;

    public const DISK = 'public';

    public const TYPE_IMAGE = 'image';
    public const TYPE_VIDEO = 'video';

    public const STATUS_PROCESSING = 'processing';
    public const STATUS_READY = 'ready';
    public const STATUS_FAILED = 'failed';

    public const FITS = ['cover', 'contain'];

    public const OVERLAY_MODES = ['none', 'full', 'header', 'footer'];

    public const TEXT_POSITIONS = [
        'top-left', 'top-center', 'top-right',
        'middle-left', 'middle-center', 'middle-right',
        'bottom-left', 'bottom-center', 'bottom-right',
    ];

    public const TEXT_SIZES = ['sm', 'md', 'lg', 'xl'];

    /** Por debajo de esto la imagen se vera borrosa en una TV Full HD. */
    public const MIN_RECOMMENDED_WIDTH = 1280;
    public const MIN_RECOMMENDED_HEIGHT = 720;

    protected $fillable = [
        'name', 'media_type', 'status', 'processing_error',
        'path', 'webp_path', 'thumbnail_path', 'poster_path',
        'original_name', 'mime_type', 'size_bytes', 'original_size_bytes',
        'width', 'height', 'media_duration', 'duration_seconds', 'fit',
        'crop_x', 'crop_y', 'crop_w', 'crop_h',
        'overlay_mode', 'overlay_size', 'overlay_color', 'overlay_opacity', 'overlay_gradient',
        'title', 'subtitle', 'badge', 'text_position', 'text_color', 'text_size',
        'sort_order', 'is_active', 'starts_at', 'ends_at',
        'created_by', 'updated_by',
    ];

    protected $hidden = ['path', 'webp_path', 'thumbnail_path', 'poster_path'];

    protected $appends = ['url', 'webp_url', 'thumbnail_url', 'poster_url', 'low_resolution'];

    protected function casts(): array
    {
        return [
            'size_bytes' => 'integer',
            'original_size_bytes' => 'integer',
            'width' => 'integer',
            'height' => 'integer',
            'media_duration' => 'float',
            'duration_seconds' => 'integer',
            'crop_x' => 'float',
            'crop_y' => 'float',
            'crop_w' => 'float',
            'crop_h' => 'float',
            'overlay_size' => 'integer',
            'overlay_opacity' => 'integer',
            'overlay_gradient' => 'boolean',
            'sort_order' => 'integer',
            'is_active' => 'boolean',
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
        ];
    }

    protected function serializeDate(\DateTimeInterface $date): string
    {
        return Carbon::instance($date)->timezone(Timezone::app())->toIso8601String();
    }

    public function createdByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Lo que la pantalla publica puede mostrar AHORA: activo, procesado y
     * dentro de su ventana de vigencia (si la tiene).
     */
    public function scopeShowable(Builder $query): Builder
    {
        $now = now();

        return $query
            ->where('is_active', true)
            ->where('status', self::STATUS_READY)
            ->where(fn (Builder $q) => $q->whereNull('starts_at')->orWhere('starts_at', '<=', $now))
            ->where(fn (Builder $q) => $q->whereNull('ends_at')->orWhere('ends_at', '>', $now));
    }

    public function scopeOrdered(Builder $query): Builder
    {
        return $query->orderBy('sort_order')->orderBy('created_at');
    }

    /**
     * Encuadre en porcentajes de la imagen, o null si se muestra centrada.
     *
     * @return array{x: float, y: float, w: float, h: float}|null
     */
    public function crop(): ?array
    {
        if ($this->media_type !== self::TYPE_IMAGE || $this->crop_w === null || $this->crop_h === null) {
            return null;
        }

        return [
            'x' => (float) $this->crop_x,
            'y' => (float) $this->crop_y,
            'w' => (float) $this->crop_w,
            'h' => (float) $this->crop_h,
        ];
    }

    /** Todas las rutas fisicas del slide, para borrarlas juntas. */
    public function storedPaths(): array
    {
        return array_values(array_filter([
            $this->path, $this->webp_path, $this->thumbnail_path, $this->poster_path,
        ]));
    }

    public function getUrlAttribute(): ?string
    {
        return self::publicUrl($this->path);
    }

    public function getWebpUrlAttribute(): ?string
    {
        return self::publicUrl($this->webp_path);
    }

    public function getThumbnailUrlAttribute(): ?string
    {
        return self::publicUrl($this->thumbnail_path);
    }

    public function getPosterUrlAttribute(): ?string
    {
        return self::publicUrl($this->poster_path);
    }

    public function getLowResolutionAttribute(): bool
    {
        if (! $this->width || ! $this->height) {
            return false;
        }

        return max($this->width, $this->height) < self::MIN_RECOMMENDED_WIDTH
            || min($this->width, $this->height) < self::MIN_RECOMMENDED_HEIGHT;
    }

    /**
     * URL RELATIVA al mismo origen (`/storage/slides/...`), nunca absoluta.
     *
     * `Storage::url()` antepone APP_URL (p. ej. http://localhost:8000). Eso
     * funciona en la computadora del servidor, pero la TV abre el sistema por
     * la IP de la red (http://192.168.1.10:3000) y para ella "localhost" es la
     * propia TV: el texto y la capa se dibujaban, la imagen no. Con una ruta
     * relativa el navegador la pide al mismo host desde el que cargo la
     * pagina, y el proxy (Vite en desarrollo, Nginx en produccion) la entrega.
     */
    public static function publicUrl(?string $path): ?string
    {
        return $path ? '/storage/'.ltrim($path, '/') : null;
    }
}
