import { useCallback, useEffect, useState } from 'react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { toast } from 'sonner';
import mediaApi from '../../api/media';
import slideshowApi from '../../api/slideshow';
import MediaPreviewTile from '../media/MediaPreviewTile';

/**
 * Selecciona imagenes de la Biblioteca de Medios (Google Drive) y las copia al
 * carrusel. El servidor descarga cada imagen, la optimiza y la guarda en el
 * disco local: la TV nunca depende de Drive.
 */
export default function GalleryImportDialog({ onHide, onImported }) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState([]);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async (term) => {
    setLoading(true);
    try {
      const res = await mediaApi.list({ category: 'image', status: 'active', per_page: 48, search: term || undefined });
      setFiles(res.data ?? []);
    } catch {
      toast.error('No se pudo cargar la galería.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => load(search), search ? 350 : 0);
    return () => clearTimeout(timer);
  }, [search, load]);

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const handleImport = async () => {
    setImporting(true);
    let ok = 0;
    for (const id of selected) {
      try {
        await slideshowApi.importFromGallery({ media_file_id: id });
        ok += 1;
      } catch (err) {
        const data = err.response?.data;
        toast.error(data?.errors?.media_file_id?.[0] || data?.errors?.file?.[0] || data?.message || 'Error al importar una imagen.');
      }
    }
    setImporting(false);
    if (ok > 0) {
      toast.success(`${ok} imagen(es) importada(s) y optimizada(s).`);
      onImported?.();
      onHide();
    }
  };

  return (
    <Dialog
      visible
      onHide={() => !importing && onHide()}
      modal
      header={null}
      className="w-full max-w-4xl"
      pt={{
        mask: { className: 'backdrop-blur-sm bg-black/30' },
        root: { className: 'rounded-2xl border-0 shadow-2xl' },
        content: { className: 'p-0 rounded-2xl' },
      }}
    >
      <div className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Importar desde la galería</h3>
            <p className="text-sm text-slate-500">
              Se guarda una copia optimizada en el servidor local; el original permanece en la galería.
            </p>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar imagen..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm sm:w-56"
          />
        </div>

        <div className="mt-4 max-h-[55vh] overflow-y-auto">
          {loading ? (
            <div className="flex h-40 items-center justify-center">
              <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
            </div>
          ) : files.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">No hay imágenes activas en la galería.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {files.map((file) => {
                const isSelected = selected.includes(file.id);
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => toggle(file.id)}
                    className={`group relative overflow-hidden rounded-xl text-left ring-2 transition ${
                      isSelected ? 'ring-indigo-600' : 'ring-transparent hover:ring-indigo-200'
                    }`}
                  >
                    <div className="aspect-video bg-slate-100">
                      <MediaPreviewTile file={file} />
                    </div>
                    <div className="px-2 py-1.5">
                      <p className="truncate text-xs font-medium text-slate-700">{file.name}</p>
                      <p className="text-[11px] text-slate-400">{file.dimensions || file.human_size}</p>
                    </div>
                    {isSelected && (
                      <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white">
                        <i className="pi pi-check text-xs" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-6 flex gap-3">
          <Button
            type="button"
            label="Cancelar"
            onClick={onHide}
            disabled={importing}
            className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            pt={{ root: { className: 'border border-slate-200' } }}
          />
          <Button
            type="button"
            label={importing ? 'Importando...' : `Importar ${selected.length || ''}`.trim()}
            loading={importing}
            disabled={importing || selected.length === 0}
            onClick={handleImport}
            className="flex-1 cursor-pointer rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            pt={{ root: { className: 'border-0' } }}
          />
        </div>
      </div>
    </Dialog>
  );
}
