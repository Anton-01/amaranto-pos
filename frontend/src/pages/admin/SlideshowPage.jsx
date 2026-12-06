import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { InputSwitch } from 'primereact/inputswitch';
import { Paginator } from 'primereact/paginator';
import { toast } from 'sonner';
import AppLayout from '../../components/layout/AppLayout';
import slideshowApi from '../../api/slideshow';
import SlideStage from '../../components/slideshow/SlideStage';
import SlideEditorDialog from '../../components/slideshow/SlideEditorDialog';
import SlideUploadDialog from '../../components/slideshow/SlideUploadDialog';
import GalleryImportDialog from '../../components/slideshow/GalleryImportDialog';
import { toStageSlide } from '../../lib/slideshow';

const TRANSITIONS = [
  { value: 'fade', label: 'Fundido' },
  { value: 'slide', label: 'Deslizar' },
  { value: 'zoom', label: 'Zoom' },
  { value: 'none', label: 'Corte' },
];

const PAGE_SIZE = 6;

const fmtSize = (bytes) =>
  bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((bytes || 0) / 1024))} KB`;

function scheduleLabel(slide) {
  const now = Date.now();
  if (slide.ends_at && new Date(slide.ends_at).getTime() <= now) return { text: 'Vencido', tone: 'bg-slate-200 text-slate-600' };
  if (slide.starts_at && new Date(slide.starts_at).getTime() > now) return { text: 'Programado', tone: 'bg-sky-100 text-sky-700' };
  return null;
}

/** Miniatura del slide con su capa y texto, usando el archivo ligero. */
function SlideThumb({ slide }) {
  const stage = toStageSlide(slide);
  const lightweight = {
    ...stage,
    type: 'image',
    url: slide.thumbnail_url || slide.poster_url || slide.url,
    webp_url: null,
  };

  if (!lightweight.url || slide.status !== 'ready') {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-800 text-slate-300">
        {slide.status === 'processing' ? (
          <>
            <div className="h-7 w-7 animate-spin rounded-full border-4 border-white/70 border-t-transparent" />
            <span className="mt-2 text-xs">Optimizando video…</span>
          </>
        ) : (
          <>
            <i className="pi pi-exclamation-triangle text-2xl text-amber-400" />
            <span className="mt-2 px-4 text-center text-xs">{slide.processing_error || 'No se pudo procesar'}</span>
          </>
        )}
      </div>
    );
  }

  return <SlideStage slide={lightweight} preview />;
}

export default function SlideshowPage() {
  const [slides, setSlides] = useState([]);
  const [settings, setSettings] = useState(null);
  const [limits, setLimits] = useState(null);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState(null);
  const [showUpload, setShowUpload] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [dragId, setDragId] = useState(null);
  // Indice del primer slide de la pagina visible (convencion del Paginator).
  const [first, setFirst] = useState(0);
  const dragOrigin = useRef(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await slideshowApi.list();
      setSlides(res.data);
      setSettings((prev) => prev ?? res.metadata.settings);
      setLimits(res.metadata.limits);
    } catch {
      if (!silent) toast.error('Error al cargar los slides.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    return () => clearTimeout(first);
  }, [load]);

  // Mientras un video se optimiza, se consulta su estado cada 5 s.
  const hasProcessing = slides.some((s) => s.status === 'processing');
  useEffect(() => {
    if (!hasProcessing) return undefined;
    const timer = setInterval(() => load({ silent: true }), 5000);
    return () => clearInterval(timer);
  }, [hasProcessing, load]);

  // --- Orden ------------------------------------------------------------
  const persistOrder = async (ordered, previous) => {
    try {
      await slideshowApi.reorder(ordered.map((s) => s.id));
    } catch {
      setSlides(previous);
      toast.error('No se pudo guardar el nuevo orden.');
    }
  };

  const move = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= slides.length) return;
    const previous = slides;
    const next = [...slides];
    [next[index], next[target]] = [next[target], next[index]];
    setSlides(next);
    // Si el slide cruza a otra pagina, la vista lo acompana.
    setFirst(Math.floor(target / PAGE_SIZE) * PAGE_SIZE);
    persistOrder(next, previous);
  };

  const handleDragOver = (e, overId) => {
    e.preventDefault();
    if (!dragId || dragId === overId) return;
    setSlides((list) => {
      const from = list.findIndex((s) => s.id === dragId);
      const to = list.findIndex((s) => s.id === overId);
      if (from < 0 || to < 0) return list;
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const handleDrop = () => {
    const previous = dragOrigin.current;
    setDragId(null);
    dragOrigin.current = null;
    if (previous && previous.map((s) => s.id).join() !== slides.map((s) => s.id).join()) {
      persistOrder(slides, previous);
    }
  };

  // --- Acciones ---------------------------------------------------------
  const handleToggle = async (slide) => {
    setSlides((list) => list.map((s) => (s.id === slide.id ? { ...s, is_active: !s.is_active } : s)));
    try {
      const res = await slideshowApi.toggleStatus(slide.id);
      toast.success(res.metadata?.message);
    } catch {
      setSlides((list) => list.map((s) => (s.id === slide.id ? { ...s, is_active: slide.is_active } : s)));
      toast.error('No se pudo cambiar la visibilidad.');
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await slideshowApi.remove(deleteTarget.id);
      setSlides((list) => list.filter((s) => s.id !== deleteTarget.id));
      toast.success('Slide eliminado.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo eliminar.');
    } finally {
      setDeleting(false);
    }
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await slideshowApi.updateSettings(settings);
      setSettings(res.data);
      toast.success(res.metadata?.message || 'Configuración guardada.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar la configuración.');
    } finally {
      setSavingSettings(false);
    }
  };

  // La pagina visible nunca queda fuera de rango (p. ej. tras borrar el ultimo
  // slide de la ultima pagina).
  const lastPageFirst = Math.max(0, Math.floor((slides.length - 1) / PAGE_SIZE) * PAGE_SIZE);
  const pageFirst = Math.min(first, lastPageFirst);
  const pageSlides = slides.slice(pageFirst, pageFirst + PAGE_SIZE);

  /** Tras subir o importar, los nuevos quedan al final: se muestra esa pagina. */
  const reloadAndShowLast = async () => {
    await load({ silent: true });
    setFirst(Number.MAX_SAFE_INTEGER);
  };

  const setSetting = (key, value) => setSettings((s) => ({ ...s, [key]: value }));
  const visibleCount = slides.filter((s) => s.is_active && s.status === 'ready' && !scheduleLabel(s)).length;

  return (
    <AppLayout>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Pantalla TV</h1>
          <p className="text-sm text-slate-500">
            Carrusel de fotos y videos del menú que se muestra a pantalla completa en la página de inicio.{' '}
            <span className="font-medium text-slate-700">{visibleCount} visible(s) ahora.</span>
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <i className="pi pi-external-link text-xs" /> Abrir pantalla
          </a>
          <Button
            label="Desde galería"
            icon="pi pi-images"
            onClick={() => setShowGallery(true)}
            className="cursor-pointer justify-center rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
            pt={{ root: { className: 'border border-indigo-200' } }}
          />
          <Button
            label="Subir archivos"
            icon="pi pi-upload"
            onClick={() => setShowUpload(true)}
            className="cursor-pointer justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            pt={{ root: { className: 'border-0' } }}
          />
        </div>
      </div>

      {/* Ajustes globales */}
      {settings && (
        <div className="mb-5 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
            <label className="text-sm">
              <span className="mb-1.5 block font-medium text-slate-700">Duración por imagen</span>
              <div className="relative">
                <input
                  type="number"
                  min={2}
                  max={600}
                  value={settings.default_duration}
                  onChange={(e) => setSetting('default_duration', Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-10 text-sm"
                />
                <span className="pointer-events-none absolute right-3 top-2 text-xs text-slate-400">seg</span>
              </div>
            </label>
            <label className="text-sm lg:col-span-2">
              <span className="mb-1.5 block font-medium text-slate-700">Transición</span>
              <div className="flex rounded-lg bg-slate-100 p-1">
                {TRANSITIONS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setSetting('transition', t.value)}
                    className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold ${
                      settings.transition === t.value ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </label>
            <div className="flex flex-col gap-2 text-sm text-slate-700">
              <label className="flex items-center gap-2">
                <InputSwitch checked={!!settings.ken_burns} onChange={(e) => setSetting('ken_burns', e.value)} />
                Zoom lento
              </label>
              <label className="flex items-center gap-2">
                <InputSwitch checked={!!settings.show_progress} onChange={(e) => setSetting('show_progress', e.value)} />
                Barra de progreso
              </label>
            </div>
            <label className="text-sm">
              <span className="mb-1.5 block font-medium text-slate-700">Fondo</span>
              <input
                type="color"
                value={settings.background_color}
                onChange={(e) => setSetting('background_color', e.target.value)}
                className="h-9 w-full cursor-pointer rounded border border-slate-200"
              />
            </label>
            <Button
              label={savingSettings ? 'Guardando...' : 'Guardar ajustes'}
              loading={savingSettings}
              onClick={saveSettings}
              className="cursor-pointer justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
              pt={{ root: { className: 'border-0' } }}
            />
          </div>
        </div>
      )}

      {/* Slides */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="aspect-video animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      ) : slides.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-slate-200 bg-white px-6 py-16 text-center">
          <i className="pi pi-desktop text-4xl text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">Aún no hay slides</p>
          <p className="mt-1 text-sm text-slate-500">Sube fotos o videos de tus platillos para mostrarlos en la TV.</p>
        </div>
      ) : (
        <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {pageSlides.map((slide, pageIndex) => {
            const index = pageFirst + pageIndex;
            const schedule = scheduleLabel(slide);
            return (
              <div
                key={slide.id}
                draggable
                onDragStart={() => {
                  setDragId(slide.id);
                  dragOrigin.current = slides;
                }}
                onDragOver={(e) => handleDragOver(e, slide.id)}
                onDrop={handleDrop}
                onDragEnd={handleDrop}
                className={`overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 transition ${
                  dragId === slide.id ? 'opacity-50 ring-2 ring-indigo-400' : ''
                } ${slide.is_active ? '' : 'opacity-70'}`}
              >
                <div className="relative aspect-video cursor-grab bg-black active:cursor-grabbing">
                  <SlideThumb slide={slide} />
                  <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                    <span className="rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">
                      #{index + 1}
                    </span>
                    <span className="rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
                      <i className={`pi ${slide.media_type === 'video' ? 'pi-video' : 'pi-image'} mr-1 text-[10px]`} />
                      {slide.media_type === 'video'
                        ? slide.duration_seconds
                          ? `${slide.duration_seconds}s`
                          : slide.media_duration
                            ? `${Math.round(slide.media_duration)}s`
                            : 'Video'
                        : `${slide.duration_seconds ?? settings?.default_duration ?? 8}s`}
                    </span>
                    {!slide.is_active && (
                      <span className="rounded-full bg-slate-700 px-2 py-0.5 text-[11px] font-medium text-white">Oculto</span>
                    )}
                    {schedule && (
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${schedule.tone}`}>{schedule.text}</span>
                    )}
                    {slide.low_resolution && (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                        Baja resolución
                      </span>
                    )}
                  </div>
                </div>

                <div className="px-3 pt-2.5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800">{slide.name}</p>
                      <p className="truncate text-xs text-slate-400">
                        {slide.width && slide.height ? `${slide.width}×${slide.height} · ` : ''}
                        {fmtSize(slide.size_bytes)}
                        {slide.original_size_bytes > slide.size_bytes && (
                          <span className="text-emerald-600"> (original {fmtSize(slide.original_size_bytes)})</span>
                        )}
                      </p>
                    </div>
                    <InputSwitch
                      checked={slide.is_active}
                      onChange={() => handleToggle(slide)}
                      tooltip={slide.is_active ? 'Visible en la pantalla' : 'Oculto'}
                      tooltipOptions={{ position: 'top' }}
                    />
                  </div>
                  <div className="mt-1 flex justify-end border-t border-slate-100 py-1">
                    <Button icon="pi pi-arrow-left" rounded text severity="secondary" aria-label="Mover antes"
                      tooltip="Mover antes" tooltipOptions={{ position: 'top' }}
                      disabled={index === 0} onClick={() => move(index, -1)} className="h-8 w-8" />
                    <Button icon="pi pi-arrow-right" rounded text severity="secondary" aria-label="Mover después"
                      tooltip="Mover después" tooltipOptions={{ position: 'top' }}
                      disabled={index === slides.length - 1} onClick={() => move(index, 1)} className="h-8 w-8" />
                    <Button icon="pi pi-pencil" rounded text severity="secondary" aria-label="Editar"
                      tooltip="Editar capa y texto" tooltipOptions={{ position: 'top' }}
                      disabled={slide.status === 'processing'} onClick={() => setEditing(slide)} className="h-8 w-8" />
                    <Button icon="pi pi-trash" rounded text severity="danger" aria-label="Eliminar"
                      tooltip="Eliminar" tooltipOptions={{ position: 'top' }}
                      onClick={() => setDeleteTarget(slide)} className="h-8 w-8" />
                  </div>
                </div>
                {slide.processing_error && slide.status === 'ready' && (
                  <p className="border-t border-amber-100 bg-amber-50 px-3 py-1.5 text-xs text-amber-700">
                    {slide.processing_error}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        {slides.length > PAGE_SIZE && (
          <div className="mt-4 flex flex-col items-center gap-1">
            <Paginator
              first={pageFirst}
              rows={PAGE_SIZE}
              totalRecords={slides.length}
              onPageChange={(e) => setFirst(e.first)}
              template="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink"
              className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200"
            />
            <p className="text-xs text-slate-500">
              Mostrando {pageFirst + 1}–{Math.min(pageFirst + PAGE_SIZE, slides.length)} de {slides.length} slides.
              Para moverlos entre páginas usa las flechas.
            </p>
          </div>
        )}
        </>
      )}

      {editing && (
        <SlideEditorDialog
          slide={editing}
          onHide={() => setEditing(null)}
          onSaved={(updated) => setSlides((list) => list.map((s) => (s.id === updated.id ? updated : s)))}
        />
      )}

      {showUpload && (
        <SlideUploadDialog limits={limits} onHide={() => setShowUpload(false)} onUploaded={reloadAndShowLast} />
      )}

      {showGallery && (
        <GalleryImportDialog onHide={() => setShowGallery(false)} onImported={reloadAndShowLast} />
      )}

      <Dialog
        visible={deleteTarget !== null}
        onHide={() => !deleting && setDeleteTarget(null)}
        modal
        header={null}
        className="w-full max-w-md"
        pt={{
          mask: { className: 'backdrop-blur-sm bg-black/30' },
          root: { className: 'rounded-2xl border-0 shadow-2xl' },
          content: { className: 'p-0' },
        }}
      >
        <div className="p-6">
          <h3 className="text-lg font-semibold text-slate-900">Eliminar «{deleteTarget?.name}»</h3>
          <p className="mt-2 text-sm text-slate-600">
            El slide desaparecerá de la pantalla y sus archivos se borrarán del servidor. Si solo quieres
            dejar de mostrarlo, usa el interruptor de visibilidad.
          </p>
          <div className="mt-6 flex gap-3">
            <Button
              type="button"
              label="Cancelar"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              pt={{ root: { className: 'border border-slate-200' } }}
            />
            <Button
              type="button"
              label={deleting ? 'Eliminando...' : 'Eliminar'}
              onClick={handleDelete}
              loading={deleting}
              disabled={deleting}
              className="flex-1 cursor-pointer rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              pt={{ root: { className: 'border-0' } }}
            />
          </div>
        </div>
      </Dialog>
    </AppLayout>
  );
}
