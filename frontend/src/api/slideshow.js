import api from './axios';

/**
 * Cliente unico del modulo de Pantalla TV (carrusel multimedia).
 */
export const slideshowApi = {
  // --- Pantalla publica (sin sesion) --------------------------------------
  publicFeed: () => api.get('/public/slideshow').then((r) => r.data.data),

  // --- Administracion -----------------------------------------------------
  list: () => api.get('/slideshow/slides').then((r) => r.data),
  update: (id, payload) => api.put(`/slideshow/slides/${id}`, payload).then((r) => r.data),
  toggleStatus: (id) => api.patch(`/slideshow/slides/${id}/toggle-status`).then((r) => r.data),
  remove: (id) => api.delete(`/slideshow/slides/${id}`).then((r) => r.data),
  reorder: (ids) => api.put('/slideshow/slides/reorder', { ids }).then((r) => r.data),
  importFromGallery: (payload) => api.post('/slideshow/slides/import', payload).then((r) => r.data),

  /**
   * Content-Type sin fijar a proposito: el navegador debe escribir el
   * boundary del multipart (ver media.js).
   */
  upload: (formData, onProgress) =>
    api
      .post('/slideshow/slides', formData, {
        headers: { 'Content-Type': undefined },
        timeout: 0,
        onUploadProgress: (event) => {
          if (onProgress && event.total) {
            onProgress(Math.round((event.loaded * 100) / event.total));
          }
        },
      })
      .then((r) => r.data),

  settings: () => api.get('/slideshow/settings').then((r) => r.data.data),
  updateSettings: (payload) => api.put('/slideshow/settings', payload).then((r) => r.data),
};

export default slideshowApi;
