<?php

/*
|--------------------------------------------------------------------------
| Carrusel Multimedia (pantalla publica de la TV)
|--------------------------------------------------------------------------
|
| Techos de subida y parametros de optimizacion. Viven aqui (no en la base)
| porque protegen la memoria y el disco del servidor: no son decisiones que
| deban poder ampliarse desde el navegador.
|
*/

return [

    // Tamano maximo aceptado por tipo, en kilobytes.
    'max_image_kb' => (int) env('SLIDESHOW_MAX_IMAGE_KB', 20480),   // 20 MB
    'max_video_kb' => (int) env('SLIDESHOW_MAX_VIDEO_KB', 204800),  // 200 MB

    /*
     * Caja maxima del derivado principal. 2560×1440 se ve nitida en TVs Full HD
     * y escala con dignidad a 4K, a una fraccion del peso de un original de
     * camara (6000×4000). Las imagenes mas pequenas NUNCA se agrandan.
     */
    'image' => [
        'max_width' => (int) env('SLIDESHOW_IMAGE_MAX_WIDTH', 2560),
        'max_height' => (int) env('SLIDESHOW_IMAGE_MAX_HEIGHT', 1440),
        'jpeg_quality' => (int) env('SLIDESHOW_JPEG_QUALITY', 86),
        'webp_quality' => (int) env('SLIDESHOW_WEBP_QUALITY', 84),
        'thumbnail_width' => 480,
    ],

    /*
     * Optimizacion de video con ffmpeg (si esta instalado). Sin ffmpeg el video
     * se publica tal cual se subio.
     */
    'video' => [
        'ffmpeg' => env('SLIDESHOW_FFMPEG_PATH', 'ffmpeg'),
        'ffprobe' => env('SLIDESHOW_FFPROBE_PATH', 'ffprobe'),
        'max_height' => (int) env('SLIDESHOW_VIDEO_MAX_HEIGHT', 1080),
        'crf' => (int) env('SLIDESHOW_VIDEO_CRF', 23),
        'preset' => env('SLIDESHOW_VIDEO_PRESET', 'veryfast'),
        'timeout' => (int) env('SLIDESHOW_VIDEO_TIMEOUT', 900),
    ],

    // Extensiones aceptadas por tipo.
    'image_extensions' => ['jpg', 'jpeg', 'png', 'webp'],
    'video_extensions' => ['mp4', 'webm', 'mov', 'm4v'],
];
