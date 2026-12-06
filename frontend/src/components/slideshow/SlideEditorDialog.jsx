import { useState } from 'react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { InputSwitch } from 'primereact/inputswitch';
import { toast } from 'sonner';
import slideshowApi from '../../api/slideshow';
import SlideStage from './SlideStage';
import SlideCropDialog from './SlideCropDialog';
import { TEXT_POSITIONS, cropOf, toStageSlide } from '../../lib/slideshow';

const OVERLAY_MODES = [
  { value: 'none', label: 'Sin capa' },
  { value: 'full', label: 'Completa' },
  { value: 'header', label: 'Header' },
  { value: 'footer', label: 'Footer' },
];

const TEXT_SIZES = [
  { value: 'sm', label: 'Chico' },
  { value: 'md', label: 'Mediano' },
  { value: 'lg', label: 'Grande' },
  { value: 'xl', label: 'Enorme' },
];

const POSITION_LABEL = {
  'top-left': 'Arriba izquierda', 'top-center': 'Arriba centro', 'top-right': 'Arriba derecha',
  'middle-left': 'Centro izquierda', 'middle-center': 'Centro', 'middle-right': 'Centro derecha',
  'bottom-left': 'Abajo izquierda', 'bottom-center': 'Abajo centro', 'bottom-right': 'Abajo derecha',
};

/** "2026-12-06T18:30:00-06:00" -> "2026-12-06T18:30" para <input type=datetime-local>. */
function toLocalInput(value) {
  if (!value) return '';
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Valor local del input -> ISO con zona, para que el backend no lo lea como UTC. */
function fromLocalInput(value) {
  return value ? new Date(value).toISOString() : null;
}

function formFromSlide(slide) {
  return {
    name: slide.name ?? '',
    duration_seconds: slide.duration_seconds ?? '',
    fit: slide.fit ?? 'cover',
    crop: cropOf(slide),
    overlay_mode: slide.overlay_mode ?? 'none',
    overlay_size: slide.overlay_size ?? 25,
    overlay_color: slide.overlay_color ?? '#000000',
    overlay_opacity: slide.overlay_opacity ?? 50,
    overlay_gradient: slide.overlay_gradient ?? true,
    title: slide.title ?? '',
    subtitle: slide.subtitle ?? '',
    badge: slide.badge ?? '',
    text_position: slide.text_position ?? 'bottom-left',
    text_color: slide.text_color ?? '#ffffff',
    text_size: slide.text_size ?? 'lg',
    is_active: slide.is_active ?? true,
    starts_at: toLocalInput(slide.starts_at),
    ends_at: toLocalInput(slide.ends_at),
  };
}

const inputClass =
  'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100';

function Field({ label, hint, error, children }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700">
        {label} {hint && <span className="text-xs font-normal text-slate-400">{hint}</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}

function Segmented({ options, value, onChange, disabled }) {
  return (
    <div className="flex rounded-lg bg-slate-100 p-1">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          disabled={disabled}
          onClick={() => onChange(opt.value)}
          className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition ${
            value === opt.value ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Edicion de un slide con vista previa en vivo.
 *
 * La vista previa usa el MISMO componente que la TV, asi que lo que se ve aqui
 * es lo que vera el cliente (escalado a 16:9).
 */
export default function SlideEditorDialog({ slide, onHide, onSaved }) {
  const [form, setForm] = useState(() => formFromSlide(slide));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [cropping, setCropping] = useState(false);
  const isImage = slide.media_type !== 'video';

  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }));
  const inBand = form.overlay_mode === 'header' || form.overlay_mode === 'footer';

  const previewSlide = toStageSlide({
    ...slide,
    ...form,
    duration_seconds: form.duration_seconds === '' ? null : Number(form.duration_seconds),
  });

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});

    const { crop, ...rest } = form;
    const payload = {
      ...rest,
      crop_x: isImage && crop ? crop.x : null,
      crop_y: isImage && crop ? crop.y : null,
      crop_w: isImage && crop ? crop.w : null,
      crop_h: isImage && crop ? crop.h : null,
      duration_seconds: form.duration_seconds === '' ? null : Number(form.duration_seconds),
      title: form.title.trim() || null,
      subtitle: form.subtitle.trim() || null,
      badge: form.badge.trim() || null,
      starts_at: fromLocalInput(form.starts_at),
      ends_at: fromLocalInput(form.ends_at),
    };

    try {
      const res = await slideshowApi.update(slide.id, payload);
      toast.success(res.metadata?.message || 'Slide actualizado.');
      onSaved?.(res.data);
      onHide();
    } catch (err) {
      const fieldErrors = err.response?.data?.errors;
      if (fieldErrors) {
        setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k, v[0]])));
        toast.warning('Verifica los campos marcados.');
      } else {
        toast.error(err.response?.data?.message || 'No se pudo guardar el slide.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      visible
      onHide={() => !saving && onHide()}
      modal
      header={null}
      className="w-full max-w-6xl"
      pt={{
        mask: { className: 'backdrop-blur-sm bg-black/30' },
        root: { className: 'rounded-2xl border-0 shadow-2xl' },
        content: { className: 'p-0 rounded-2xl' },
      }}
    >
      <form onSubmit={handleSave} className="grid gap-6 p-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Vista previa */}
        <div className="lg:sticky lg:top-0 lg:self-start">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900">Editar slide</h3>
            <span className="text-xs text-slate-400">Vista previa 16:9</span>
          </div>
          <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black shadow-inner ring-1 ring-slate-200">
            <SlideStage slide={previewSlide} preview playing loopVideo />
          </div>
          {isImage && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                icon="pi pi-expand"
                label="Ajustar encuadre"
                onClick={() => setCropping(true)}
                className="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
                pt={{ root: { className: 'border border-indigo-200' } }}
              />
              {form.crop ? (
                <>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                    Encuadre personalizado
                  </span>
                  <button
                    type="button"
                    onClick={() => set('crop')(null)}
                    className="text-xs font-medium text-slate-500 underline hover:text-rose-600"
                  >
                    Quitar
                  </button>
                </>
              ) : (
                <span className="text-xs text-slate-400">Centrada automáticamente</span>
              )}
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">
            {slide.width && slide.height ? `${slide.width} × ${slide.height} px` : ''}
            {slide.low_resolution && (
              <span className="ml-2 font-medium text-amber-600">
                Resolución baja: podría verse borrosa en la TV (se recomienda 1920 × 1080 o más).
              </span>
            )}
          </p>
        </div>

        {/* Formulario */}
        <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
          <Field label="Nombre interno" error={errors.name}>
            <input
              className={inputClass}
              value={form.name}
              maxLength={120}
              onChange={(e) => set('name')(e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Tiempo en pantalla"
              hint={slide.media_type === 'video' ? '(vacío = video completo)' : '(vacío = global)'}
              error={errors.duration_seconds}
            >
              <div className="relative">
                <input
                  type="number"
                  min={2}
                  max={600}
                  className={`${inputClass} pr-10`}
                  value={form.duration_seconds}
                  onChange={(e) => set('duration_seconds')(e.target.value)}
                />
                <span className="pointer-events-none absolute right-3 top-2 text-xs text-slate-400">seg</span>
              </div>
            </Field>
            <Field label="Encuadre">
              <Segmented
                options={[{ value: 'cover', label: 'Llenar' }, { value: 'contain', label: 'Completa' }]}
                value={form.fit}
                onChange={set('fit')}
              />
            </Field>
          </div>

          <section className="space-y-3 rounded-xl border border-slate-200 p-4">
            <h4 className="text-sm font-semibold text-slate-800">Capa sobre el multimedia</h4>
            <Segmented options={OVERLAY_MODES} value={form.overlay_mode} onChange={set('overlay_mode')} />

            {form.overlay_mode !== 'none' && (
              <>
                {inBand && (
                  <Field label={`Alto de la franja: ${form.overlay_size}%`} error={errors.overlay_size}>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      value={form.overlay_size}
                      onChange={(e) => set('overlay_size')(Number(e.target.value))}
                      className="w-full accent-indigo-600"
                    />
                  </Field>
                )}
                <div className="grid grid-cols-[auto_1fr] items-end gap-3">
                  <Field label="Color">
                    <input
                      type="color"
                      value={form.overlay_color.slice(0, 7)}
                      onChange={(e) => set('overlay_color')(e.target.value)}
                      className="h-9 w-14 cursor-pointer rounded border border-slate-200"
                    />
                  </Field>
                  <Field label={`Opacidad: ${form.overlay_opacity}%`}>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={form.overlay_opacity}
                      onChange={(e) => set('overlay_opacity')(Number(e.target.value))}
                      className="w-full accent-indigo-600"
                    />
                  </Field>
                </div>
                <label className="flex items-center gap-3 text-sm text-slate-700">
                  <InputSwitch checked={form.overlay_gradient} onChange={(e) => set('overlay_gradient')(e.value)} />
                  Degradado suave
                </label>
              </>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 p-4">
            <h4 className="text-sm font-semibold text-slate-800">Texto</h4>
            <Field label="Título" error={errors.title}>
              <input
                className={inputClass}
                value={form.title}
                maxLength={150}
                placeholder="Tacos al pastor"
                onChange={(e) => set('title')(e.target.value)}
              />
            </Field>
            <Field label="Descripción" error={errors.subtitle}>
              <textarea
                rows={2}
                className={inputClass}
                value={form.subtitle}
                maxLength={300}
                placeholder="Con piña asada, cebolla y cilantro"
                onChange={(e) => set('subtitle')(e.target.value)}
              />
            </Field>
            <Field label="Etiqueta destacada" hint="(precio, promoción…)" error={errors.badge}>
              <input
                className={inputClass}
                value={form.badge}
                maxLength={60}
                placeholder="$129"
                onChange={(e) => set('badge')(e.target.value)}
              />
            </Field>

            <div className="grid grid-cols-[auto_1fr] gap-4">
              <Field label="Posición">
                <div className="grid w-28 grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                  {TEXT_POSITIONS.map((pos) => {
                    const disabledRow = inBand && !pos.startsWith(form.overlay_mode === 'header' ? 'top' : 'bottom');
                    const selected = inBand
                      ? form.text_position.split('-')[1] === pos.split('-')[1] && !disabledRow
                      : form.text_position === pos;
                    return (
                      <button
                        key={pos}
                        type="button"
                        title={POSITION_LABEL[pos]}
                        aria-label={POSITION_LABEL[pos]}
                        disabled={disabledRow}
                        onClick={() => set('text_position')(pos)}
                        className={`h-7 rounded transition ${
                          selected ? 'bg-indigo-600' : disabledRow ? 'bg-slate-100' : 'bg-white hover:bg-indigo-100'
                        }`}
                      />
                    );
                  })}
                </div>
              </Field>
              <div className="space-y-3">
                <Field label="Tamaño">
                  <Segmented options={TEXT_SIZES} value={form.text_size} onChange={set('text_size')} />
                </Field>
                <Field label="Color del texto">
                  <input
                    type="color"
                    value={form.text_color.slice(0, 7)}
                    onChange={(e) => set('text_color')(e.target.value)}
                    className="h-9 w-14 cursor-pointer rounded border border-slate-200"
                  />
                </Field>
              </div>
            </div>
            {inBand && (
              <p className="text-xs text-slate-500">
                Con capa tipo {form.overlay_mode}, el texto se coloca dentro de la franja; eliges su alineación horizontal.
              </p>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 p-4">
            <h4 className="text-sm font-semibold text-slate-800">Publicación</h4>
            <label className="flex items-center gap-3 text-sm text-slate-700">
              <InputSwitch checked={form.is_active} onChange={(e) => set('is_active')(e.value)} />
              Visible en la pantalla
            </label>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mostrar desde" hint="(opcional)" error={errors.starts_at}>
                <input
                  type="datetime-local"
                  className={inputClass}
                  value={form.starts_at}
                  onChange={(e) => set('starts_at')(e.target.value)}
                />
              </Field>
              <Field label="Mostrar hasta" hint="(opcional)" error={errors.ends_at}>
                <input
                  type="datetime-local"
                  className={inputClass}
                  value={form.ends_at}
                  onChange={(e) => set('ends_at')(e.target.value)}
                />
              </Field>
            </div>
          </section>

          <div className="flex gap-3 pt-1">
            <Button
              type="button"
              label="Cancelar"
              onClick={onHide}
              disabled={saving}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              pt={{ root: { className: 'border border-slate-200' } }}
            />
            <Button
              type="submit"
              label={saving ? 'Guardando...' : 'Guardar'}
              loading={saving}
              disabled={saving}
              className="flex-1 cursor-pointer rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              pt={{ root: { className: 'border-0' } }}
            />
          </div>
        </div>
      </form>

      {cropping && (
        <SlideCropDialog
          src={slide.url}
          initialCrop={form.crop}
          onHide={() => setCropping(false)}
          onApply={(crop) => {
            set('crop')(crop);
            setCropping(false);
          }}
        />
      )}
    </Dialog>
  );
}
