import { useRef, useState } from 'react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { toast } from 'sonner';
import slideshowApi from '../../api/slideshow';
import SlideCropDialog from './SlideCropDialog';

const fmtSize = (bytes) =>
  bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * Subida de varias imagenes/videos a la vez. Se envian UNO POR UNO: el
 * servidor optimiza cada imagen al recibirla y en paralelo competirian por la
 * memoria de PHP.
 */
export default function SlideUploadDialog({ limits, onHide, onUploaded }) {
  const inputRef = useRef(null);
  const [queue, setQueue] = useState([]); // { file, progress, status, error }
  const [dragging, setDragging] = useState(false);
  const [running, setRunning] = useState(false);
  // { id, url } del archivo que se esta encuadrando (object URL local).
  const [cropTarget, setCropTarget] = useState(null);

  const imageExt = limits?.image_extensions ?? ['jpg', 'jpeg', 'png', 'webp'];
  const videoExt = limits?.video_extensions ?? ['mp4', 'webm'];
  const accept = [...imageExt, ...videoExt].map((e) => `.${e}`).join(',');

  const addFiles = (fileList) => {
    const items = Array.from(fileList).map((file) => {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      const isImage = imageExt.includes(ext);
      const isVideo = videoExt.includes(ext);
      const maxMb = isImage ? limits?.max_image_mb : limits?.max_video_mb;
      let error = null;
      if (!isImage && !isVideo) error = 'Formato no soportado';
      else if (maxMb && file.size > maxMb * 1048576) error = `Excede ${maxMb} MB`;
      return { id: `${file.name}-${file.size}-${Math.random()}`, file, isVideo, progress: 0, status: error ? 'error' : 'pending', error };
    });
    setQueue((q) => [...q, ...items]);
  };

  const update = (id, patch) => setQueue((q) => q.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const startUpload = async () => {
    setRunning(true);
    let ok = 0;
    for (const item of queue) {
      if (item.status !== 'pending') continue;
      update(item.id, { status: 'uploading' });
      const form = new FormData();
      form.append('file', item.file);
      if (item.crop) {
        form.append('crop_x', item.crop.x);
        form.append('crop_y', item.crop.y);
        form.append('crop_w', item.crop.w);
        form.append('crop_h', item.crop.h);
      }
      try {
        await slideshowApi.upload(form, (progress) =>
          update(item.id, { progress, status: progress >= 100 ? 'processing' : 'uploading' })
        );
        update(item.id, { status: 'done', progress: 100 });
        ok += 1;
      } catch (err) {
        const data = err.response?.data;
        const message =
          data?.errors?.file?.[0] ||
          data?.message ||
          (err.response?.status === 413 ? 'El archivo excede el límite del servidor' : 'Error al subir');
        update(item.id, { status: 'error', error: message });
      }
    }
    setRunning(false);
    if (ok > 0) {
      toast.success(`${ok} archivo(s) agregado(s) al carrusel.`);
      onUploaded?.();
    }
  };

  const openCrop = (item) => setCropTarget({ id: item.id, url: URL.createObjectURL(item.file), crop: item.crop ?? null });
  const closeCrop = () => {
    if (cropTarget) URL.revokeObjectURL(cropTarget.url);
    setCropTarget(null);
  };

  const pending = queue.filter((i) => i.status === 'pending').length;
  const allDone = queue.length > 0 && pending === 0 && !running;

  return (
    <Dialog
      visible
      onHide={() => !running && onHide()}
      modal
      header={null}
      className="w-full max-w-2xl"
      pt={{
        mask: { className: 'backdrop-blur-sm bg-black/30' },
        root: { className: 'rounded-2xl border-0 shadow-2xl' },
        content: { className: 'p-0 rounded-2xl' },
      }}
    >
      <div className="p-6">
        <h3 className="text-lg font-semibold text-slate-900">Subir imágenes o videos</h3>
        <p className="mt-1 text-sm text-slate-500">
          Las imágenes se optimizan automáticamente para pantalla completa (hasta 2560 px, JPEG + WebP).
          {limits?.video_optimization
            ? ' Los videos se convierten a MP4 1080p en segundo plano.'
            : ' Los videos se publican tal cual: súbelos en MP4 (H.264) 1080p.'}
        </p>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFiles(e.dataTransfer.files);
          }}
          disabled={running}
          className={`mt-4 flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
            dragging ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
          }`}
        >
          <i className="pi pi-cloud-upload text-3xl text-indigo-500" />
          <span className="mt-2 text-sm font-semibold text-slate-700">Arrastra archivos aquí o haz clic</span>
          <span className="mt-1 text-xs text-slate-400">
            Imágenes {imageExt.join(', ').toUpperCase()} (máx. {limits?.max_image_mb ?? 20} MB) · Videos{' '}
            {videoExt.join(', ').toUpperCase()} (máx. {limits?.max_video_mb ?? 200} MB)
          </span>
          <span className="mt-1 text-xs text-slate-400">Recomendado: horizontal 16:9, mínimo 1920 × 1080 px</span>
          <span className="mt-1 text-xs text-slate-400">Usa «Encuadre» en cada imagen para elegir qué parte se verá en la TV.</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accept}
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {queue.length > 0 && (
          <ul className="mt-4 max-h-72 space-y-2 overflow-y-auto">
            {queue.map((item) => (
              <li key={item.id} className="rounded-lg border border-slate-200 px-3 py-2">
                <div className="flex items-center gap-3">
                  <i className={`pi ${item.isVideo ? 'pi-video' : 'pi-image'} text-slate-400`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-700">{item.file.name}</p>
                    <p className="text-xs text-slate-400">
                      {fmtSize(item.file.size)}
                      {item.status === 'processing' && ' · Optimizando…'}
                      {item.status === 'done' && ' · Listo'}
                    </p>
                  </div>
                  {item.status === 'done' && <i className="pi pi-check-circle text-emerald-500" />}
                  {item.status === 'error' && <span className="text-xs font-medium text-rose-600">{item.error}</span>}
                  {item.status === 'pending' && !running && !item.isVideo && (
                    <button
                      type="button"
                      onClick={() => openCrop(item)}
                      className={`rounded-md px-2 py-1 text-xs font-semibold ${
                        item.crop ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                      }`}
                    >
                      <i className="pi pi-expand mr-1 text-[10px]" />
                      {item.crop ? 'Encuadre listo' : 'Encuadre'}
                    </button>
                  )}
                  {item.status === 'pending' && !running && (
                    <button
                      type="button"
                      onClick={() => setQueue((q) => q.filter((i) => i.id !== item.id))}
                      className="text-slate-400 hover:text-rose-500"
                      aria-label="Quitar"
                    >
                      <i className="pi pi-times" />
                    </button>
                  )}
                </div>
                {(item.status === 'uploading' || item.status === 'processing') && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full bg-indigo-500 transition-all ${item.status === 'processing' ? 'animate-pulse' : ''}`}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex gap-3">
          <Button
            type="button"
            label={allDone ? 'Cerrar' : 'Cancelar'}
            onClick={onHide}
            disabled={running}
            className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            pt={{ root: { className: 'border border-slate-200' } }}
          />
          <Button
            type="button"
            label={running ? 'Subiendo...' : `Subir ${pending || ''}`.trim()}
            loading={running}
            disabled={running || pending === 0}
            onClick={startUpload}
            className="flex-1 cursor-pointer rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            pt={{ root: { className: 'border-0' } }}
          />
        </div>
      </div>

      {cropTarget && (
        <SlideCropDialog
          src={cropTarget.url}
          initialCrop={cropTarget.crop}
          title="Encuadre antes de subir"
          onHide={closeCrop}
          onApply={(crop) => {
            update(cropTarget.id, { crop });
            closeCrop();
          }}
        />
      )}
    </Dialog>
  );
}
