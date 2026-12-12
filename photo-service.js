(function (root) {
  'use strict';
  const MAX_INPUT = 20 * 1024 * 1024, MAX_OUTPUT = 2 * 1024 * 1024;
  function identifier(value) {
    if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(value)) throw new Error('Choose a valid walk.');
    return value;
  }
  let database;
  const urls = new Map();
  function openDB() {
    if (!root.indexedDB) return Promise.reject(new Error('Photo storage is unavailable in this browser.'));
    if (!database) database = new Promise((resolve, reject) => {
      const request = indexedDB.open('ramble-photos-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => { database = null; reject(new Error('Could not open photo storage.')); };
    });
    return database;
  }
  async function transaction(mode, action) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('photos', mode), request = action(tx.objectStore('photos'));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(new Error(tx.error?.name === 'QuotaExceededError' ? 'Your device photo storage is full. Delete a photo and try again.' : 'Could not save photo changes.'));
    });
  }
  function display(record) {
    if (!urls.has(record.id)) urls.set(record.id, URL.createObjectURL(record.blob));
    const {blob, ...photo} = record;
    return {...photo, url: urls.get(record.id), canDelete: true};
  }
  function canvasBlob(canvas, quality) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('This photo could not be prepared.')), 'image/jpeg', quality));
  }
  async function preparePhoto(file) {
    if (!file || !file.size || file.size > MAX_INPUT) throw new Error('Choose a photo under 20 MB.');
    if (!/^image\/(jpeg|jpg|png|webp|heic|heif|avif)$/i.test(file.type || '')) throw new Error('Choose a JPEG, PNG, WebP or a supported iPhone photo.');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image(); image.decoding = 'async';
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('Your browser could not open that image. Try a JPEG or PNG.')); image.src = url; });
      const scale = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Photo preparation is unavailable in this browser.');
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let photo = await canvasBlob(canvas, 0.86);
      if (photo.size > MAX_OUTPUT) photo = await canvasBlob(canvas, 0.7);
      if (photo.size > MAX_OUTPUT) photo = await canvasBlob(canvas, 0.5);
      if (photo.size > MAX_OUTPUT) throw new Error('That photo is too detailed to upload. Choose a smaller version.');
      canvas.width = canvas.height = 1;
      return photo;
    } finally { URL.revokeObjectURL(url); }
  }
  const service = {
    async library() {
      const rows = await transaction('readonly', store => store.getAll());
      return {photos: rows.sort((a,b) => b.createdAt.localeCompare(a.createdAt)).map(display)};
    },
    async list(routeId) {
      identifier(routeId);
      const data = await service.library();
      return {photos: data.photos.filter(p => p.routeId === routeId)};
    },
    async upload(routeId, file, options) {
      identifier(routeId);
      const caption = String(options?.caption || '').trim();
      if (Array.from(caption).length > 240) throw new Error('Keep photo captions to 240 characters.');
      const blob = await preparePhoto(file);
      const db = await openDB();
      const record = {id: routeId + '~' + crypto.randomUUID(), routeId, caption, createdAt: new Date().toISOString(), blob};
      await new Promise((resolve, reject) => {
        const tx = db.transaction('photos', 'readwrite'), store = tx.objectStore('photos');
        let limitError;
        const request = store.getAll();
        request.onsuccess = () => {
          if (request.result.length >= 300 || request.result.filter(p => p.routeId === routeId).length >= 12) {
            limitError = new Error('Photo limit reached: 12 per walk, 300 in total. Delete a photo first.'); tx.abort();
          } else store.add(record);
        };
        tx.oncomplete = resolve;
        tx.onabort = tx.onerror = () => reject(limitError || new Error('Photo could not be saved. Check available device storage.'));
      });
      return display(record);
    },
    async remove(id) {
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+~[0-9a-f-]{36}$/.test(id)) throw new Error('Choose a valid photo.');
      await transaction('readwrite', store => store.delete(id));
      if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
      return {deleted: true};
    },
    preparePhoto,
    limits: { perRoute: 12, perUser: 300, maxInputBytes: MAX_INPUT },
  };
  root.AmblePhotos = Object.freeze(service);
})(typeof window === 'undefined' ? globalThis : window);
