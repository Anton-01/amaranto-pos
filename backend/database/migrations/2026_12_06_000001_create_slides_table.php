<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Slides del carrusel multimedia que se proyecta en la TV del comedor.
     *
     * A diferencia de la Biblioteca de Medios (bytes privados en Google Drive),
     * los archivos de un slide viven en el disco `public` del servidor: la TV
     * los pide en bucle, sin sesion, y cada vuelta del carrusel no puede costar
     * una ida a Google ni un renglon de auditoria.
     *
     * Cada slide guarda las RUTAS de sus derivados optimizados (no URLs: el
     * dominio cambia entre desarrollo y produccion), y la configuracion de su
     * capa (overlay) y de su texto en columnas explicitas para que la API las
     * valide una por una.
     */
    public function up(): void
    {
        Schema::create('slides', function (Blueprint $table) {
            $table->uuid('id')->primary();

            // Nombre interno, solo para el panel de administracion.
            $table->string('name', 120);

            // image | video
            $table->string('media_type', 10);

            // processing | ready | failed — un video se optimiza en la cola.
            $table->string('status', 15)->default('ready');
            $table->string('processing_error')->nullable();

            // Derivados en el disco `public`.
            $table->string('path');                       // archivo principal (JPEG / MP4)
            $table->string('webp_path')->nullable();      // variante WebP de la imagen
            $table->string('thumbnail_path')->nullable(); // miniatura del panel
            $table->string('poster_path')->nullable();    // primer cuadro del video

            $table->string('original_name');
            $table->string('mime_type', 100);
            $table->unsignedBigInteger('size_bytes')->default(0);
            $table->unsignedBigInteger('original_size_bytes')->default(0);
            $table->unsignedInteger('width')->nullable();
            $table->unsignedInteger('height')->nullable();

            // Duracion propia del video (segundos), leida con ffprobe.
            $table->decimal('media_duration', 8, 2)->nullable();

            // Tiempo en pantalla. NULL = usar el valor global (imagen) o la
            // duracion completa del video.
            $table->unsignedSmallInteger('duration_seconds')->nullable();

            // cover = llena la pantalla recortando; contain = muestra todo.
            $table->string('fit', 10)->default('cover');

            // --- Capa sobre el multimedia -------------------------------------
            // none | full | header | footer
            $table->string('overlay_mode', 10)->default('none');
            // Alto de la franja en header/footer (porcentaje de la pantalla).
            $table->unsignedTinyInteger('overlay_size')->default(25);
            $table->string('overlay_color', 9)->default('#000000');
            $table->unsignedTinyInteger('overlay_opacity')->default(50);
            // Degradado suave hacia el multimedia en lugar de un corte duro.
            $table->boolean('overlay_gradient')->default(true);

            // --- Texto --------------------------------------------------------
            $table->string('title', 150)->nullable();
            $table->string('subtitle', 300)->nullable();
            $table->string('badge', 60)->nullable(); // p. ej. el precio "$129"
            // top-left … bottom-right (rejilla 3×3)
            $table->string('text_position', 15)->default('bottom-left');
            $table->string('text_color', 9)->default('#ffffff');
            // sm | md | lg | xl
            $table->string('text_size', 4)->default('lg');

            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);

            // Ventana opcional de vigencia (promociones de temporada).
            $table->timestampTz('starts_at')->nullable();
            $table->timestampTz('ends_at')->nullable();

            $table->uuid('created_by')->nullable();
            $table->uuid('updated_by')->nullable();
            $table->timestampsTz();

            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('updated_by')->references('id')->on('users')->nullOnDelete();

            // La pantalla publica siempre pide "activos, en orden".
            $table->index(['is_active', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('slides');
    }
};
