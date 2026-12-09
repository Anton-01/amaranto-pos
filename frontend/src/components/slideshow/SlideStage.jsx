import { forwardRef, useEffect, useRef, useState } from 'react';
import { cropBox, hexToRgba } from '../../lib/slideshow';

/**
 * Dibuja UN slide: multimedia + capa + texto.
 *
 * Es el mismo componente en la TV y en la vista previa del editor, de modo que
 * lo que el gerente ve al configurar es exactamente lo que vera el cliente.
 * Las medidas de texto son relativas al tamano MEDIDO del escenario (en px),
 * asi que una miniatura de 400 px y una TV de 4K guardan la misma proporcion.
 * No se usan vw/vh: algunos navegadores de Smart TV calculan esas unidades
 * contra un "viewport" distinto del area que realmente se ve.
 */

// Tamano del titulo en % del ancho del escenario.
const TITLE_SIZE = { sm: 3, md: 4, lg: 5.2, xl: 6.6 };

/*
 * Margen de seguridad: las TV suelen recortar (overscan) un 3-5 % de cada
 * borde, asi que el texto se mantiene lejos de las orillas.
 */
const SAFE_X = 7; // % del ancho
const SAFE_Y = 8; // % del alto

const JUSTIFY = { left: 'flex-start', center: 'center', right: 'flex-end' };
const ALIGN = { top: 'flex-start', middle: 'center', bottom: 'flex-end' };

function overlayStyle(overlay, textRow) {
  const { mode, size = 25, color, opacity = 50, gradient } = overlay;
  const solid = hexToRgba(color, opacity / 100);
  const clear = hexToRgba(color, 0);

  if (mode === 'header' || mode === 'footer') {
    const isHeader = mode === 'header';
    return {
      position: 'absolute',
      left: 0,
      right: 0,
      [isHeader ? 'top' : 'bottom']: 0,
      height: `${size}%`,
      background: gradient
        ? `linear-gradient(${isHeader ? 'to bottom' : 'to top'}, ${solid} 0%, ${solid} 55%, ${clear} 100%)`
        : solid,
    };
  }

  if (mode === 'full') {
    let background = solid;
    if (gradient) {
      // Mas denso del lado donde vive el texto, para que se lea sin apagar el platillo.
      background =
        textRow === 'top'
          ? `linear-gradient(to bottom, ${solid} 0%, ${hexToRgba(color, (opacity / 100) * 0.35)} 60%, ${clear} 100%)`
          : textRow === 'bottom'
            ? `linear-gradient(to top, ${solid} 0%, ${hexToRgba(color, (opacity / 100) * 0.35)} 60%, ${clear} 100%)`
            : `radial-gradient(ellipse at center, ${solid} 0%, ${hexToRgba(color, (opacity / 100) * 0.4)} 70%, ${clear} 100%)`;
    }
    return { position: 'absolute', inset: 0, background };
  }

  return null;
}

function SlideText({ text, overlay, W, H }) {
  // W(n) / H(n): n % del ancho / alto del escenario, como longitud CSS.
  const hasContent = text?.title || text?.subtitle || text?.badge;
  if (!hasContent) return null;

  const [row, col] = (text.position || 'bottom-left').split('-');
  const inBand = overlay?.mode === 'header' || overlay?.mode === 'footer';
  const titleSize = TITLE_SIZE[text.size] ?? TITLE_SIZE.lg;
  const color = text.color || '#ffffff';

  /*
   * En modo franja (header/footer) el texto vive DENTRO de la franja: se
   * conserva la alineacion horizontal elegida y se centra verticalmente en ella.
   */
  const box = inBand
    ? {
        position: 'absolute',
        left: 0,
        right: 0,
        [overlay.mode === 'header' ? 'top' : 'bottom']: 0,
        height: `${overlay.size ?? 25}%`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: JUSTIFY[col] ?? 'flex-start',
        padding: `0 ${W(SAFE_X)}`,
      }
    : {
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: ALIGN[row] ?? 'flex-end',
        justifyContent: JUSTIFY[col] ?? 'flex-start',
        padding: `${H(SAFE_Y)} ${W(SAFE_X)}`,
      };

  const textAlign = col === 'center' ? 'center' : col === 'right' ? 'right' : 'left';
  const itemsAlign = JUSTIFY[col] ?? 'flex-start';

  return (
    <div style={box}>
      <div
        style={{
          maxWidth: inBand ? W(100 - SAFE_X * 2) : W(70),
          color,
          textAlign,
          display: 'flex',
          flexDirection: 'column',
          alignItems: itemsAlign,
          textShadow: `0 ${W(0.2)} ${W(1.2)} rgba(0,0,0,0.45)`,
        }}
      >
        {text.title && (
          <h2
            style={{
              fontSize: W(titleSize),
              lineHeight: 1.05,
              fontWeight: 800,
              letterSpacing: '-0.02em',
              margin: 0,
            }}
          >
            {text.title}
          </h2>
        )}
        {text.subtitle && (
          <p
            style={{
              fontSize: W(Math.max(titleSize * 0.42, 1.8)),
              lineHeight: 1.3,
              fontWeight: 500,
              opacity: 0.92,
              margin: text.title ? `${W(titleSize * 0.18)} 0 0` : 0,
              whiteSpace: 'pre-line',
            }}
          >
            {text.subtitle}
          </p>
        )}
        {text.badge && (
          <span
            style={{
              display: 'inline-block',
              marginTop: text.title || text.subtitle ? W(titleSize * 0.26) : 0,
              padding: `${W(titleSize * 0.1)} ${W(titleSize * 0.32)}`,
              borderRadius: '999px',
              background: color,
              color: hexToRgba('#000000', 0.88),
              fontSize: W(Math.max(titleSize * 0.5, 2)),
              fontWeight: 800,
              textShadow: 'none',
              boxShadow: `0 ${W(0.4)} ${W(1.6)} rgba(0,0,0,0.35)`,
            }}
          >
            {text.badge}
          </span>
        )}
      </div>
    </div>
  );
}

/** Tamano en px del escenario, actualizado al cambiar de tamano. */
function useStageSize(stageRef) {
  const [size, setSize] = useState(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => {
      // offsetWidth/Height: tamano de layout, sin las transformaciones de las
      // transiciones (zoom), que falsearian la medida.
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      if (width > 0 && height > 0) {
        setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [stageRef]);

  return size;
}

/**
 * Imagen con encuadre opcional.
 *
 * Sin encuadre: `object-fit` centrado de siempre. Con encuadre: una "ventana"
 * con la proporcion del recorte se ajusta al escenario (cover/contain) y la
 * imagen se desplaza y escala dentro de ella para que solo se vea el
 * rectangulo elegido. El archivo nunca se modifica.
 */
function CroppableImage({ slide, fit, mediaStyle, onMediaError, animation, stageAspect }) {
  const crop = slide.crop;
  const canCrop = crop && crop.w > 0 && crop.h > 0 && slide.width > 0 && slide.height > 0;

  const picture = (imgStyle) => (
    <picture>
      {slide.webp_url && <source srcSet={slide.webp_url} type="image/webp" />}
      <img
        src={slide.url}
        alt={slide.text?.title || ''}
        decoding="async"
        draggable={false}
        onError={onMediaError}
        style={imgStyle}
      />
    </picture>
  );

  if (!canCrop) {
    return picture({ ...mediaStyle, transformOrigin: 'center center', animation });
  }

  const cropAspect = (crop.w * slide.width) / (crop.h * slide.height);
  const box = cropBox(cropAspect, stageAspect, fit);

  return (
    <div
      style={{
        position: 'absolute',
        overflow: 'hidden',
        width: `${box.width}%`,
        height: `${box.height}%`,
        left: `${box.left}%`,
        top: `${box.top}%`,
        transformOrigin: 'center center',
        animation,
      }}
    >
      {picture({
        position: 'absolute',
        maxWidth: 'none',
        width: `${(100 / crop.w) * 100}%`,
        height: `${(100 / crop.h) * 100}%`,
        left: `${(-crop.x / crop.w) * 100}%`,
        top: `${(-crop.y / crop.h) * 100}%`,
      })}
    </div>
  );
}

/**
 * @param {object}  props.slide      formato publico (ver toStageSlide)
 * @param {boolean} props.kenBurns   acercamiento lento en imagenes
 * @param {number}  props.durationMs duracion del acercamiento
 * @param {boolean} props.playing    reproduce el video (solo el slide visible)
 * @param {boolean} props.loopVideo  repite el video (carrusel de un solo slide)
 */
const SlideStage = forwardRef(function SlideStage(
  { slide, kenBurns = false, durationMs = 8000, playing = false, loopVideo = false, onVideoEnded, onMediaError, preview = false },
  videoRef,
) {
  /*
   * Todas las medidas del texto salen del tamano real del escenario, igual en
   * la TV que en la vista previa del panel.
   */
  const stageRef = useRef(null);
  const stageSize = useStageSize(stageRef);
  const stageAspect = stageSize ? stageSize.width / stageSize.height : 16 / 9;
  // Antes de la primera medicion se cae a unidades de ventana / contenedor.
  const W = (n) => (stageSize ? `${((n * stageSize.width) / 100).toFixed(2)}px` : `${n}${preview ? 'cqw' : 'vw'}`);
  const H = (n) => (stageSize ? `${((n * stageSize.height) / 100).toFixed(2)}px` : `${n}${preview ? 'cqh' : 'vh'}`);
  const fit = slide.fit === 'contain' ? 'contain' : 'cover';
  const [textRow] = (slide.text?.position || 'bottom-left').split('-');
  const overlay = slide.overlay ? overlayStyle(slide.overlay, textRow) : null;

  const mediaStyle = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: fit,
  };

  return (
    <div
      ref={stageRef}
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', containerType: preview ? 'size' : undefined }}
    >
      {slide.type === 'video' ? (
        <video
          ref={videoRef}
          key={slide.url}
          src={slide.url}
          poster={slide.poster_url || undefined}
          muted
          playsInline
          autoPlay={playing}
          loop={loopVideo}
          preload="auto"
          onEnded={onVideoEnded}
          onError={onMediaError}
          controls={false}
          style={mediaStyle}
        />
      ) : (
        <CroppableImage
          slide={slide}
          fit={fit}
          mediaStyle={mediaStyle}
          onMediaError={onMediaError}
          animation={kenBurns && !preview ? `slideshow-kenburns ${durationMs}ms linear forwards` : undefined}
          stageAspect={stageAspect}
        />
      )}

      {overlay && <div style={overlay} />}
      <SlideText text={slide.text} overlay={slide.overlay} W={W} H={H} />
    </div>
  );
});

export default SlideStage;
