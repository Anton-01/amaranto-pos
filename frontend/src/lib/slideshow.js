/**
 * Utilidades compartidas del modulo Pantalla TV (reproductor y editor).
 */

export const TEXT_POSITIONS = [
  'top-left', 'top-center', 'top-right',
  'middle-left', 'middle-center', 'middle-right',
  'bottom-left', 'bottom-center', 'bottom-right',
];


export function hexToRgba(hex, alpha = 1) {
  const clean = String(hex || '#000000').replace('#', '');
  const value = clean.length >= 6 ? clean.slice(0, 6) : '000000';
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Normaliza un slide del API admin (columnas planas) al formato publico. */
export function toStageSlide(slide) {
  if (slide.overlay && slide.text) return slide;

  return {
    id: slide.id,
    type: slide.media_type,
    url: slide.url,
    webp_url: slide.webp_url,
    poster_url: slide.poster_url,
    fit: slide.fit,
    width: slide.width,
    height: slide.height,
    crop: cropOf(slide),
    duration_seconds: slide.duration_seconds,
    overlay: {
      mode: slide.overlay_mode,
      size: slide.overlay_size,
      color: slide.overlay_color,
      opacity: slide.overlay_opacity,
      gradient: slide.overlay_gradient,
    },
    text: {
      title: slide.title,
      subtitle: slide.subtitle,
      badge: slide.badge,
      position: slide.text_position,
      color: slide.text_color,
      size: slide.text_size,
    },
  };
}

/** Encuadre {x, y, w, h} en % de la imagen a partir de las columnas planas. */
export function cropOf(slide) {
  if (slide.crop !== undefined) return slide.crop;
  if (slide.media_type === 'video' || slide.crop_w == null || slide.crop_h == null) return null;
  return {
    x: Number(slide.crop_x) || 0,
    y: Number(slide.crop_y) || 0,
    w: Number(slide.crop_w),
    h: Number(slide.crop_h),
  };
}

/**
 * Caja (en % del escenario) que ocupa el recorte para cubrir o contener el
 * escenario sin deformarse. Se calcula con porcentajes simples —sin max(),
 * aspect-ratio ni unidades de contenedor— para que funcione en los
 * navegadores de Smart TV.
 *
 * @param {number} cropAspect   ancho/alto del recorte en pixeles
 * @param {number} stageAspect  ancho/alto del escenario
 */
export function cropBox(cropAspect, stageAspect, fit = 'cover') {
  const wider = cropAspect > stageAspect;
  const fillHeight = fit === 'contain' ? !wider : wider;
  const width = fillHeight ? (cropAspect / stageAspect) * 100 : 100;
  const height = fillHeight ? 100 : (stageAspect / cropAspect) * 100;
  return { width, height, left: (100 - width) / 2, top: (100 - height) / 2 };
}
