<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Encuadre de la imagen de un slide (no destructivo).
     *
     * Rectangulo visible expresado en PORCENTAJES de la imagen (0–100). Se
     * guarda como dato y no se recorta el archivo: el encuadre se puede
     * corregir o quitar cuando se quiera, y los porcentajes valen igual para
     * la imagen completa, su WebP y su miniatura. NULL = encuadre centrado.
     */
    public function up(): void
    {
        Schema::table('slides', function (Blueprint $table) {
            $table->decimal('crop_x', 7, 4)->nullable()->after('fit');
            $table->decimal('crop_y', 7, 4)->nullable()->after('crop_x');
            $table->decimal('crop_w', 7, 4)->nullable()->after('crop_y');
            $table->decimal('crop_h', 7, 4)->nullable()->after('crop_w');
        });
    }

    public function down(): void
    {
        Schema::table('slides', function (Blueprint $table) {
            $table->dropColumn(['crop_x', 'crop_y', 'crop_w', 'crop_h']);
        });
    }
};
