import { useEffect, useState } from 'react';
import { actOnTraining, berry, guideFiles, initialTraining } from './brand-training';
import { demoId } from './model';

const channel = 'fm-brand-training-v1';
let connection;
function connect() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(channel, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('brands');
      db.createObjectStore('files');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connection = null; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => { connection = null; throw error; });
  return connection;
}

// Content, receipts and file bytes commit in one transaction, including first-visit seeding.
async function transaction(edit, uploads = []) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['brands', 'files'], 'readwrite');
    const brands = tx.objectStore('brands'), files = tx.objectStore('files');
    let data, result, failure;
    tx.oncomplete = () => resolve({ data, result });
    tx.onabort = () => reject(failure || tx.error || new Error('Не удалось сохранить данные обучения.'));
    const request = brands.get(berry.id);
    request.onsuccess = () => {
      try {
        data = request.result ?? initialTraining();
        if (!request.result) {
          for (const file of guideFiles) files.put(new Blob([file.text], {type:'text/plain;charset=utf-8'}), file.id);
        }
        if (edit) {
          result = edit(data);
          if (result !== false) {
            for (const { meta, file } of uploads) files.put(file, meta.id);
          }
        }
        if (edit || !request.result) brands.put(data, berry.id);
      } catch (error) { failure = error; tx.abort(); }
    };
  });
}

export async function getTrainingFile(id) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const request = db.transaction('files').objectStore('files').get(id);
    request.onsuccess = () => request.result ? resolve(request.result) : reject(new Error('Вложение недоступно в этом браузере.'));
    request.onerror = () => reject(request.error);
  });
}

function storageError(error) {
  if (error?.name === 'QuotaExceededError') return 'Для вложений не хватило места. Выберите файл меньшего размера.';
  if (error?.name === 'SecurityError' || error?.name === 'InvalidStateError') return 'Браузер ограничил локальное хранилище. Откройте кабинет в обычной вкладке.';
  return error?.message || 'Не удалось открыть данные обучения.';
}
export function useTrainingData(enabled) {
  const [data, setData] = useState(null);
  const [problem, setProblem] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    function refresh() {
      transaction().then(({data: latest}) => { if (live) { setData(latest); setProblem(''); } })
        .catch(error => { if (live) setProblem(storageError(error)); });
    }
    function changed(event) { if (event.key === channel) refresh(); }
    refresh();
    window.addEventListener('storage', changed);
    window.addEventListener('focus', refresh);
    return () => { live = false; window.removeEventListener('storage', changed); window.removeEventListener('focus', refresh); };
  }, [enabled, retry]);
  async function commit(user, directory, action, selected = []) {
    try {
      const uploads = selected.map(file => ({ file, meta: {id:demoId(), name:file.name, size:file.size, type:file.type} }));
      const { data: latest, result } = await transaction(current =>
        actOnTraining(current, user, directory, { ...action, files: uploads.map(row => row.meta) }), uploads);
      setData(latest);
      setProblem('');
      try { localStorage.setItem(channel, demoId()); } catch { /* Focus still refreshes other tabs. */ }
      return result;
    } catch (error) { throw new Error(storageError(error)); }
  }
  return { data, problem, reload: () => setRetry(n => n + 1), commit };
}
