import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import slideshowApi from '../../api/slideshow';
import SlideStage from '../../components/slideshow/SlideStage';

/**
 * Pantalla publica: el carrusel del menu a pantalla completa para la TV.
 *
 * Pensada para correr DIAS sin que nadie la toque:
 *  - Pregunta por cambios cada `refresh_seconds` y aplica el nuevo contenido
 *    al terminar el slide en curso (nunca corta un video a la mitad).
 *  - Si la red cae sigue reproduciendo lo ultimo que recibio (localStorage +
 *    cache HTTP de los archivos).
 *  - Pide un Wake Lock para que la TV/navegador no apague la pantalla.
 *  - Oculta el cursor; los controles aparecen solo al mover el mouse.
 *  - Se recarga sola cada 12 h, en el cambio de slide, para liberar memoria.
 */

const CACHE_KEY = 'cronos_slideshow_feed';
const RELOAD_AFTER_MS = 12 * 60 * 60 * 1000;
const CONTROLS_HIDE_MS = 3000;
const VIDEO_SAFETY_MS = 10 * 60 * 1000;

const ENTER_ANIMATION = {
  fade: 'slideshow-fade-in',
  slide: 'slideshow-slide-in',
  zoom: 'slideshow-zoom-in',
};

function readCachedFeed() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || null;
  } catch {
    return null;
  }
}

function isExpired(slide) {
  return slide.ends_at ? new Date(slide.ends_at).getTime() <= Date.now() : false;
}

let webpSupport;
function supportsWebp() {
  if (webpSupport === undefined) {
    try {
      const canvas = document.createElement('canvas');
      webpSupport = canvas.toDataURL('image/webp').startsWith('data:image/webp');
    } catch {
      webpSupport = false;
    }
  }
  return webpSupport;
}

function preload(slide) {
  if (!slide || slide.type !== 'image') return;
  const img = new Image();
  img.decoding = 'async';
  img.src = slide.webp_url && supportsWebp() ? slide.webp_url : slide.url;
}

// Leidos una vez al cargar el modulo (la pagina se recarga entera cada 12 h).
const INITIAL_FEED = readCachedFeed();
const PAGE_STARTED_AT = Date.now();

export default function SlideshowDisplayPage() {
  const [feed, setFeed] = useState(INITIAL_FEED);
  const [index, setIndex] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [leaving, setLeaving] = useState(null); // { slide, key }
  const [controlsVisible, setControlsVisible] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const rootRef = useRef(null);
  const videoRef = useRef(null);
  const pendingFeed = useRef(null);
  const versionRef = useRef(INITIAL_FEED?.version ?? null);
  const consecutiveErrors = useRef(0);
  const hideTimer = useRef(null);

  const slides = feed?.slides ?? [];
  const settings = feed?.settings ?? {};
  const current = slides.length ? slides[index % slides.length] : null;
  const transition = settings.transition ?? 'fade';
  const transitionMs = transition === 'none' ? 0 : settings.transition_ms ?? 900;

  // --- Sincronizacion con el servidor -----------------------------------
  /*
   * El estado "vivo" del carrusel se lee de refs dentro de los callbacks: el
   * avance lo disparan temporizadores y eventos de video, y un closure viejo
   * avanzaria desde un indice que ya no es el que esta en pantalla.
   */
  const feedRef = useRef(feed);
  const indexRef = useRef(0);

  const applyFeed = useCallback((next) => {
    feedRef.current = next;
    setFeed(next);
  }, []);

  const fetchFeed = useCallback(async () => {
    try {
      const data = await slideshowApi.publicFeed();
      if (data.version === versionRef.current) return;

      versionRef.current = data.version;
      localStorage.setItem(CACHE_KEY, JSON.stringify(data));

      const prev = feedRef.current;
      if (!prev || !prev.slides?.length) {
        // Sin nada en pantalla se aplica al instante.
        indexRef.current = 0;
        setIndex(0);
        applyFeed(data);
        return;
      }

      // Con un carrusel en curso, la lista nueva entra al cambiar de slide;
      // los ajustes globales (fondo, progreso, transicion) de inmediato.
      pendingFeed.current = data;
      applyFeed({ ...prev, settings: data.settings });
    } catch {
      // Sin red: se sigue reproduciendo lo ultimo conocido.
    }
  }, [applyFeed]);

  useEffect(() => {
    const first = setTimeout(fetchFeed, 0);
    const seconds = Math.max(15, settings.refresh_seconds ?? 60);
    const timer = setInterval(fetchFeed, seconds * 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [fetchFeed, settings.refresh_seconds]);

  // --- Avance del carrusel ---------------------------------------------
  const advance = useCallback(() => {
    if (Date.now() - PAGE_STARTED_AT > RELOAD_AFTER_MS) {
      window.location.reload();
      return;
    }

    const prevSlides = feedRef.current?.slides ?? [];
    const prevCurrent = prevSlides.length ? prevSlides[indexRef.current % prevSlides.length] : null;

    let list = prevSlides;
    if (pendingFeed.current) {
      const incoming = pendingFeed.current;
      pendingFeed.current = null;
      applyFeed(incoming);
      list = incoming.slides ?? [];
    }

    if (!list.length) {
      indexRef.current = 0;
      setIndex(0);
      return;
    }

    // Continua desde el slide actual dentro de la (posible) lista nueva.
    const from = prevCurrent ? list.findIndex((s) => s.id === prevCurrent.id) : -1;
    let next = (from + 1) % list.length;
    for (let i = 0; i < list.length && isExpired(list[next]); i += 1) {
      next = (next + 1) % list.length;
    }

    if (prevCurrent && list[next].id !== prevCurrent.id) {
      setLeaving({ slide: prevCurrent, key: `leave-${prevCurrent.id}-${Date.now()}` });
    }

    indexRef.current = next;
    setIndex(next);
    setCycle((c) => c + 1);
    preload(list[(next + 1) % list.length]);
  }, [applyFeed]);

  // La capa saliente se retira al terminar la transicion.
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => setLeaving(null), transitionMs + 50);
    return () => clearTimeout(timer);
  }, [leaving, transitionMs]);

  // Temporizador del slide actual.
  const durationMs = current
    ? (current.duration_seconds ?? (current.type === 'image' ? settings.default_duration ?? 8 : null)) * 1000 || null
    : null;

  useEffect(() => {
    if (!current) return undefined;
    preload(slides[(index + 1) % slides.length]);

    // Un unico slide: se queda fijo (el video se repite solo).
    if (slides.length === 1 && !pendingFeed.current) {
      const poll = setInterval(() => pendingFeed.current && advance(), 2000);
      return () => clearInterval(poll);
    }

    // Video sin duracion propia: avanza al terminar (con tope de seguridad).
    const wait = durationMs ?? VIDEO_SAFETY_MS;
    const timer = setTimeout(advance, wait);
    return () => clearTimeout(timer);
    // `cycle` reinicia el temporizador aunque el indice se repita.
  }, [current?.id, cycle, durationMs, slides.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleVideoEnded = () => {
    consecutiveErrors.current = 0;
    if (durationMs === null && slides.length > 1) advance();
  };

  const handleMediaError = () => {
    consecutiveErrors.current += 1;
    // Si TODO falla (servidor caido) se espera antes de reintentar, sin bucle.
    const delay = consecutiveErrors.current >= Math.max(slides.length, 1) ? 15000 : 800;
    setTimeout(() => {
      if (consecutiveErrors.current >= Math.max(slides.length, 1)) consecutiveErrors.current = 0;
      advance();
    }, delay);
  };

  // --- Pantalla encendida (Wake Lock) ----------------------------------
  useEffect(() => {
    let lock = null;
    const request = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          lock = await navigator.wakeLock.request('screen');
        }
      } catch {
        // No soportado o denegado: la TV debe configurarse sin ahorro de energia.
      }
    };
    request();
    const onVisible = () => document.visibilityState === 'visible' && request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release?.().catch(() => {});
    };
  }, []);

  // --- Pantalla completa y controles -----------------------------------
  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!document.fullscreenElement) {
      el?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), CONTROLS_HIDE_MS);
  }, []);

  useEffect(() => () => clearTimeout(hideTimer.current), []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'f' || e.key === 'F') toggleFullscreen();
      if (e.key === 'ArrowRight' && slides.length > 1) advance();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleFullscreen, advance, slides.length]);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Amaranto — Menú';
    return () => {
      document.title = previous;
    };
  }, []);

  const background = settings.background_color || '#000000';
  const enter = ENTER_ANIMATION[transition];
  const showProgress = settings.show_progress && current && slides.length > 1 && durationMs;

  return (
    <div
      ref={rootRef}
      className="slideshow-root fixed inset-0 select-none overflow-hidden"
      style={{ background, cursor: controlsVisible ? 'default' : 'none' }}
      onMouseMove={revealControls}
      onTouchStart={revealControls}
      onDoubleClick={toggleFullscreen}
    >
      {leaving && (
        <div
          key={leaving.key}
          className="absolute inset-0"
          style={{
            zIndex: 1,
            animation: transition === 'slide' ? `slideshow-slide-out ${transitionMs}ms ease-in-out forwards` : undefined,
          }}
        >
          <SlideStage slide={leaving.slide} />
        </div>
      )}

      {current && (
        <div
          key={`${current.id}-${cycle}`}
          className="absolute inset-0"
          style={{
            zIndex: 2,
            animation: enter && transitionMs ? `${enter} ${transitionMs}ms ease-in-out both` : undefined,
          }}
        >
          <SlideStage
            ref={videoRef}
            slide={current}
            playing
            loopVideo={slides.length === 1 || current.duration_seconds != null}
            kenBurns={settings.ken_burns && current.type === 'image'}
            durationMs={(durationMs ?? 8000) + transitionMs}
            onVideoEnded={handleVideoEnded}
            onMediaError={handleMediaError}
          />
        </div>
      )}

      {!current && feed !== null && <EmptyScreen />}

      {showProgress && (
        <div className="absolute inset-x-0 bottom-0 z-10 h-[0.35vh] bg-white/10">
          <div
            key={`progress-${current.id}-${cycle}`}
            className="h-full origin-left bg-white/70"
            style={{ animation: `slideshow-progress ${durationMs}ms linear forwards` }}
          />
        </div>
      )}

      {DEBUG && <DebugInfo />}

      <div
        className={`absolute right-4 top-4 z-20 flex items-center gap-2 transition-opacity duration-300 ${
          controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <Link
          to="/login"
          className="rounded-full bg-black/60 px-4 py-2 text-sm font-medium text-white backdrop-blur hover:bg-black/80"
        >
          Iniciar sesión
        </Link>
        <button
          type="button"
          onClick={toggleFullscreen}
          className="rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-white"
        >
          {isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
        </button>
      </div>
    </div>
  );
}

/*
 * `/?debug=1` muestra las medidas que reporta el navegador de la TV. Sirve
 * para diagnosticar televisores que escalan o recortan la imagen.
 */
const DEBUG = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug');

function readMetrics() {
  return {
    viewport: `${window.innerWidth}×${window.innerHeight}`,
    screen: `${window.screen?.width}×${window.screen?.height}`,
    dpr: window.devicePixelRatio,
    vw: `${(window.innerWidth / 100).toFixed(1)}px`,
    ua: navigator.userAgent,
  };
}

function DebugInfo() {
  const [metrics, setMetrics] = useState(readMetrics);

  useEffect(() => {
    const onResize = () => setMetrics(readMetrics());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 30,
        maxWidth: '80%',
        padding: '24px 32px',
        borderRadius: 12,
        background: 'rgba(0,0,0,0.85)',
        color: '#fff',
        font: '24px/1.5 monospace',
        border: '4px solid #f59e0b',
      }}
    >
      <div>Ventana: {metrics.viewport}</div>
      <div>Pantalla: {metrics.screen}</div>
      <div>Escala (dpr): {metrics.dpr}</div>
      <div>1vw = {metrics.vw}</div>
      <div style={{ fontSize: 16, marginTop: 12, wordBreak: 'break-all' }}>{metrics.ua}</div>
    </div>
  );
}

function EmptyScreen() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-black text-center text-white">
      <p className="text-[6vw] font-black tracking-tight">Amaranto</p>
      <p className="mt-2 text-[1.6vw] text-white/60">Muy pronto verás aquí lo mejor de nuestro menú.</p>
    </div>
  );
}
