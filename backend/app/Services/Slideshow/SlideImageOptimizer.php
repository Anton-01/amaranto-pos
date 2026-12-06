<?php

namespace App\Services\Slideshow;

use GdImage;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

/**
 * Convierte una imagen subida en los derivados que la TV realmente pide.
 *
 * Un original de camara (6000×4000, 12 MB, orientacion en EXIF) es el peor
 * archivo posible para una pantalla que lo carga en bucle: pesa diez veces lo
 * necesario, puede aparecer girado y el navegador de la TV lo reescala en cada
 * vuelta. Aqui se hace UNA vez, en el servidor:
 *
 *   1. Se corrige la orientacion EXIF (fotos de celular).
 *   2. Se reduce a la caja maxima configurada (2560×1440 por defecto) con
 *      remuestreo bicubico, SIN agrandar nunca una imagen chica.
 *   3. Se aplica un enfoque suave cuando la reduccion fue fuerte, para
 *      recuperar la nitidez que el remuestreo suaviza.
 *   4. Se aplana la transparencia sobre negro (fondo natural de una TV).
 *   5. Se escriben: JPEG progresivo (compatibilidad universal), WebP (mitad
 *      de peso en navegadores modernos) y una miniatura para el panel.
 *
 * Usa GD, que ya esta compilado en las imagenes Docker del backend.
 */
class SlideImageOptimizer
{
    /**
     * @return array{path: string, webp_path: ?string, thumbnail_path: string, width: int, height: int, size_bytes: int, mime_type: string}
     */
    public function optimize(string $sourceFile, string $directory): array
    {
        $this->raiseMemoryLimit();

        $image = $this->load($sourceFile);
        $image = $this->applyExifOrientation($image, $sourceFile);

        $srcW = imagesx($image);
        $srcH = imagesy($image);

        [$width, $height] = $this->fitInside(
            $srcW,
            $srcH,
            (int) config('slideshow.image.max_width', 2560),
            (int) config('slideshow.image.max_height', 1440),
        );

        $main = $this->resample($image, $srcW, $srcH, $width, $height);

        // Reduccion de mas de 1.5× -> enfoque suave.
        if ($srcW / max($width, 1) > 1.5) {
            imageconvolution($main, [[0, -1, 0], [-1, 12, -1], [0, -1, 0]], 8, 0);
        }

        $thumbW = min((int) config('slideshow.image.thumbnail_width', 480), $width);
        $thumbH = (int) max(1, round($height * $thumbW / max($width, 1)));
        $thumb = $this->resample($main, $width, $height, $thumbW, $thumbH);

        $disk = Storage::disk('public');

        $jpegPath = $directory.'/image.jpg';
        $disk->put($jpegPath, $this->encodeJpeg($main, (int) config('slideshow.image.jpeg_quality', 86)));

        $webpPath = null;
        if (function_exists('imagewebp')) {
            $webp = $this->encodeWebp($main, (int) config('slideshow.image.webp_quality', 84));
            if ($webp !== null) {
                $webpPath = $directory.'/image.webp';
                $disk->put($webpPath, $webp);
            }
        }

        $thumbPath = $directory.'/thumb.jpg';
        $disk->put($thumbPath, $this->encodeJpeg($thumb, 80));

        imagedestroy($image);
        imagedestroy($main);
        imagedestroy($thumb);

        return [
            'path' => $jpegPath,
            'webp_path' => $webpPath,
            'thumbnail_path' => $thumbPath,
            'width' => $width,
            'height' => $height,
            'size_bytes' => (int) $disk->size($jpegPath),
            'mime_type' => 'image/jpeg',
        ];
    }

    /**
     * Miniatura JPEG a partir de un archivo (se usa con el poster del video).
     */
    public function thumbnail(string $sourceFile, string $targetPath, int $maxWidth = 480): void
    {
        $image = $this->load($sourceFile);
        $w = imagesx($image);
        $h = imagesy($image);
        $tw = min($maxWidth, $w);
        $th = (int) max(1, round($h * $tw / max($w, 1)));

        $thumb = $this->resample($image, $w, $h, $tw, $th);
        Storage::disk('public')->put($targetPath, $this->encodeJpeg($thumb, 80));

        imagedestroy($image);
        imagedestroy($thumb);
    }

    private function load(string $file): GdImage
    {
        $info = @getimagesize($file);
        if (! is_array($info)) {
            throw new RuntimeException('El archivo no es una imagen valida o esta danado.');
        }

        $image = match ($info[2]) {
            IMAGETYPE_JPEG => @imagecreatefromjpeg($file),
            IMAGETYPE_PNG => @imagecreatefrompng($file),
            IMAGETYPE_WEBP => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($file) : false,
            IMAGETYPE_GIF => @imagecreatefromgif($file),
            default => false,
        };

        if (! $image instanceof GdImage) {
            throw new RuntimeException('Formato de imagen no soportado. Usa JPG, PNG o WebP.');
        }

        // Las paletas (GIF / PNG-8) se pasan a color verdadero antes de remuestrear.
        if (! imageistruecolor($image)) {
            imagepalettetotruecolor($image);
        }

        return $image;
    }

    /**
     * Las fotos de celular guardan la rotacion en EXIF en lugar de rotar los
     * pixeles. GD ignora EXIF, asi que sin esto la mitad de las fotos verticales
     * aparecerian acostadas en la TV.
     */
    private function applyExifOrientation(GdImage $image, string $file): GdImage
    {
        if (! function_exists('exif_read_data')) {
            return $image;
        }

        $exif = @exif_read_data($file);
        $orientation = is_array($exif) ? (int) ($exif['Orientation'] ?? 1) : 1;

        $rotated = match ($orientation) {
            3 => imagerotate($image, 180, 0),
            6 => imagerotate($image, -90, 0),
            8 => imagerotate($image, 90, 0),
            default => null,
        };

        if (in_array($orientation, [2, 4, 5, 7], true)) {
            // Variantes espejo: poco comunes, se corrigen con flip + rotacion.
            $flipped = $image;
            imageflip($flipped, IMG_FLIP_HORIZONTAL);
            $rotated = match ($orientation) {
                4 => imagerotate($flipped, 180, 0),
                5 => imagerotate($flipped, 90, 0),
                7 => imagerotate($flipped, -90, 0),
                default => null,
            };

            return $rotated instanceof GdImage ? $rotated : $flipped;
        }

        if ($rotated instanceof GdImage) {
            imagedestroy($image);

            return $rotated;
        }

        return $image;
    }

    /** @return array{0: int, 1: int} */
    private function fitInside(int $w, int $h, int $maxW, int $maxH): array
    {
        // Una imagen vertical usa la caja girada: 1440×2560 en lugar de 2560×1440.
        if ($h > $w) {
            [$maxW, $maxH] = [$maxH, $maxW];
        }

        $ratio = min($maxW / $w, $maxH / $h, 1.0);

        return [(int) max(1, round($w * $ratio)), (int) max(1, round($h * $ratio))];
    }

    private function resample(GdImage $src, int $srcW, int $srcH, int $w, int $h): GdImage
    {
        $dst = imagecreatetruecolor($w, $h);

        // Fondo negro para aplanar cualquier transparencia.
        imagefill($dst, 0, 0, imagecolorallocate($dst, 0, 0, 0));
        imagealphablending($dst, true);

        if (function_exists('imagesetinterpolation')) {
            imagesetinterpolation($dst, IMG_BICUBIC);
        }

        imagecopyresampled($dst, $src, 0, 0, 0, 0, $w, $h, $srcW, $srcH);

        return $dst;
    }

    private function encodeJpeg(GdImage $image, int $quality): string
    {
        imageinterlace($image, true); // JPEG progresivo: se pinta completo y luego se afina.
        ob_start();
        imagejpeg($image, null, max(40, min(95, $quality)));

        return (string) ob_get_clean();
    }

    private function encodeWebp(GdImage $image, int $quality): ?string
    {
        ob_start();
        $ok = imagewebp($image, null, max(40, min(95, $quality)));
        $bytes = (string) ob_get_clean();

        return $ok && $bytes !== '' ? $bytes : null;
    }

    private function raiseMemoryLimit(): void
    {
        $current = ini_get('memory_limit');
        if ($current === '-1') {
            return;
        }

        $bytes = $this->toBytes((string) $current);
        if ($bytes < 768 * 1024 * 1024) {
            @ini_set('memory_limit', '768M');
        }
    }

    private function toBytes(string $value): int
    {
        $value = trim($value);
        $unit = strtolower(substr($value, -1));
        $number = (int) $value;

        return match ($unit) {
            'g' => $number * 1024 ** 3,
            'm' => $number * 1024 ** 2,
            'k' => $number * 1024,
            default => $number,
        };
    }
}
