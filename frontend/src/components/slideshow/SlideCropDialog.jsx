import { useCallback, useEffect, useRef, useState } from 'react';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';

/**
 * Encuadre de la imagen de un slide con cropper.js (la misma libreria que el
 * editor de la Biblioteca de Medios).
 *
 * El recuadro se fija por defecto a 16:9 —la forma de la TV— para que lo que
 * queda dentro sea exactamente lo que se vera en pantalla. El resultado es un
 * rectangulo en PORCENTAJES de la imagen: no se recorta el archivo, asi que el
 * encuadre se puede corregir o quitar en cualquier momento.
 *
 * `checkOrientation: false` es deliberado: el navegador ya muestra las fotos
 * de celular giradas segun su EXIF, igual que las guarda el servidor. Si
 * cropper.js aplicara el EXIF por su cuenta, las coordenadas quedarian en el
 * sistema de la foto SIN girar y el encuadre caeria en otro lugar.
 */

const TV_ASPECT = 16 / 9;
const STEP = 0.05; // 5 % de la imagen por clic

const ASPECTS = [
  { label: 'TV 16:9', value: TV_ASPECT },
  { label: 'Libre', value: NaN },
];

const round = (n) => Math.round(n * 10000) / 10000;

export default function SlideCropDialog({ src, initialCrop, onApply, onHide, title = 'Ajustar encuadre' }) {
  /*
   * Callback ref en estado, no useRef: el Dialog de PrimeReact monta su
   * contenido un tick DESPUES del primer render, y un efecto que leyera un
   * ref en ese momento encontraria null y nunca volveria a correr.
   */
  const [image, setImage] = useState(null);
  const cropperRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [aspect, setAspect] = useState(TV_ASPECT);
  const initialRef = useRef(initialCrop);

  useEffect(() => {
    if (!image) return undefined;

    const cropper = new Cropper(image, {
      viewMode: 1,
      dragMode: 'move',
      aspectRatio: TV_ASPECT,
      autoCropArea: 1,
      background: false,
      checkOrientation: false,
      toggleDragModeOnDblclick: false,
      responsive: true,
      ready() {
        const crop = initialRef.current;
        if (crop) {
          const { naturalWidth: nw, naturalHeight: nh } = cropper.getImageData();
          // Un encuadre guardado con otra proporcion abre en modo libre.
          const savedAspect = (crop.w * nw) / (crop.h * nh);
          if (Math.abs(savedAspect - TV_ASPECT) > 0.02) {
            cropper.setAspectRatio(NaN);
            setAspect(NaN);
          }
          cropper.setData({ x: (crop.x / 100) * nw, y: (crop.y / 100) * nh, width: (crop.w / 100) * nw, height: (crop.h / 100) * nh });
        }
        setReady(true);
      },
    });
    cropperRef.current = cropper;

    return () => {
      cropper.destroy();
      cropperRef.current = null;
    };
  }, [image, src]);

  const changeAspect = (value) => {
    setAspect(value);
    cropperRef.current?.setAspectRatio(value);
  };

  /** Mueve el recuadro dentro de la imagen; cropper.js lo limita a sus bordes. */
  const nudge = useCallback((dx, dy) => {
    const cropper = cropperRef.current;
    if (!cropper) return;
    const { naturalWidth: nw, naturalHeight: nh } = cropper.getImageData();
    const d = cropper.getData();
    cropper.setData({
      x: Math.min(Math.max(0, d.x + dx * nw), nw - d.width),
      y: Math.min(Math.max(0, d.y + dy * nh), nh - d.height),
    });
  }, []);

  const center = (axis) => {
    const cropper = cropperRef.current;
    if (!cropper) return;
    const { naturalWidth: nw, naturalHeight: nh } = cropper.getImageData();
    const d = cropper.getData();
    cropper.setData({
      x: axis === 'y' ? d.x : (nw - d.width) / 2,
      y: axis === 'x' ? d.y : (nh - d.height) / 2,
    });
  };

  /** Acerca (recuadro mas chico) o aleja (mas grande) manteniendo el centro. */
  const zoom = (factor) => {
    const cropper = cropperRef.current;
    if (!cropper) return;
    const { naturalWidth: nw, naturalHeight: nh } = cropper.getImageData();
    const d = cropper.getData();
    let width = d.width * factor;
    let height = d.height * factor;
    const scale = Math.min(1, nw / width, nh / height);
    width *= scale;
    height *= scale;
    if (width < nw * 0.08) return;
    const cx = d.x + d.width / 2;
    const cy = d.y + d.height / 2;
    cropper.setData({
      width,
      height,
      x: Math.min(Math.max(0, cx - width / 2), nw - width),
      y: Math.min(Math.max(0, cy - height / 2), nh - height),
    });
  };

  const fillMax = () => {
    const cropper = cropperRef.current;
    if (!cropper) return;
    const { naturalWidth: nw, naturalHeight: nh } = cropper.getImageData();
    const ratio = Number.isNaN(aspect) ? nw / nh : aspect;
    const width = Math.min(nw, nh * ratio);
    const height = width / ratio;
    cropper.setData({ x: (nw - width) / 2, y: (nh - height) / 2, width, height });
  };

  const apply = () => {
    const cropper = cropperRef.current;
    if (!cropper) return;
    const { naturalWidth: nw, naturalHeight: nh } = cropper.getImageData();
    const d = cropper.getData();
    const x = Math.max(0, (d.x / nw) * 100);
    const y = Math.max(0, (d.y / nh) * 100);
    onApply({
      x: round(x),
      y: round(y),
      w: round(Math.min(100 - x, (d.width / nw) * 100)),
      h: round(Math.min(100 - y, (d.height / nh) * 100)),
    });
  };

  const tool =
    'inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40';

  return (
    <Dialog
      visible
      onHide={onHide}
      modal
      header={null}
      className="w-full max-w-5xl"
      pt={{
        mask: { className: 'backdrop-blur-sm bg-black/40' },
        root: { className: 'rounded-2xl border-0 shadow-2xl' },
        content: { className: 'p-0 rounded-2xl' },
      }}
    >
      <div className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
            <p className="text-sm text-slate-500">
              Arrastra la imagen o el recuadro. Lo que quede dentro es lo que se verá en la TV.
            </p>
          </div>
          <div className="flex rounded-lg bg-slate-100 p-1">
            {ASPECTS.map((opt) => {
              const active = Number.isNaN(opt.value) ? Number.isNaN(aspect) : aspect === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => changeAspect(opt.value)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                    active ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 h-[55vh] overflow-hidden rounded-xl bg-slate-900">
          <img ref={setImage} src={src} alt="" className="block max-w-full" />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className={tool} disabled={!ready} onClick={() => nudge(0, -STEP)} title="Mover arriba">
            <i className="pi pi-arrow-up text-xs" /> Arriba
          </button>
          <button type="button" className={tool} disabled={!ready} onClick={() => nudge(0, STEP)} title="Mover abajo">
            <i className="pi pi-arrow-down text-xs" /> Abajo
          </button>
          <button type="button" className={tool} disabled={!ready} onClick={() => nudge(-STEP, 0)} title="Mover a la izquierda">
            <i className="pi pi-arrow-left text-xs" /> Izquierda
          </button>
          <button type="button" className={tool} disabled={!ready} onClick={() => nudge(STEP, 0)} title="Mover a la derecha">
            <i className="pi pi-arrow-right text-xs" /> Derecha
          </button>
          <span className="mx-1 h-6 w-px bg-slate-200" />
          <button type="button" className={tool} disabled={!ready} onClick={() => center('both')}>
            <i className="pi pi-stop-circle text-xs" /> Centrar
          </button>
          <button type="button" className={tool} disabled={!ready} onClick={() => center('x')}>
            Centrar horizontal
          </button>
          <button type="button" className={tool} disabled={!ready} onClick={() => center('y')}>
            Centrar vertical
          </button>
          <span className="mx-1 h-6 w-px bg-slate-200" />
          <button type="button" className={tool} disabled={!ready} onClick={() => zoom(0.9)} title="Acercar">
            <i className="pi pi-search-plus text-xs" /> Acercar
          </button>
          <button type="button" className={tool} disabled={!ready} onClick={() => zoom(1 / 0.9)} title="Alejar">
            <i className="pi pi-search-minus text-xs" /> Alejar
          </button>
          <button type="button" className={tool} disabled={!ready} onClick={fillMax}>
            <i className="pi pi-arrows-alt text-xs" /> Máximo
          </button>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Button
            type="button"
            label="Quitar encuadre"
            onClick={() => onApply(null)}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
            pt={{ root: { className: 'border border-slate-200' } }}
          />
          <div className="flex flex-1 justify-end gap-3">
            <Button
              type="button"
              label="Cancelar"
              onClick={onHide}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              pt={{ root: { className: 'border border-slate-200' } }}
            />
            <Button
              type="button"
              label="Aplicar encuadre"
              disabled={!ready}
              onClick={apply}
              className="cursor-pointer rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              pt={{ root: { className: 'border-0' } }}
            />
          </div>
        </div>
      </div>
    </Dialog>
  );
}
