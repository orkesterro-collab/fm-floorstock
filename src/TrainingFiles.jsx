import { useEffect, useState } from 'react';
import { Download, Paperclip, X } from 'lucide-react';
import { getTrainingFile } from './training-store';

function sizeLabel(bytes) {
  return bytes < 1000000 ? Math.max(1, Math.round(bytes / 1000)) + ' КБ' : (bytes / 1000000).toLocaleString('ru', {maximumFractionDigits:1}) + ' МБ';
}
function Attachment({ file }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  useEffect(() => {
    if (!open) return;
    let live = true, address;
    getTrainingFile(file.id).then(async blob => {
      if (!live) return;
      address = URL.createObjectURL(blob);
      setUrl(address);
      if (file.type === 'text/plain' && blob.size <= 128000) {
        const value = await blob.text();
        if (live) setText(value);
      }
    }).catch(failure => { if (live) setError(failure.message); });
    return () => { live = false; if (address) URL.revokeObjectURL(address); };
  }, [open, file.id, file.type]);
  return <div className="train-file"><button type="button" aria-expanded={open}
    onClick={() => { setUrl(''); setText(''); setError(''); setOpen(!open); }}>
    <Paperclip size={16} /><span>{file.name}</span><small>{sizeLabel(file.size)}</small></button>
    {open && <div className="train-file-preview">
      {error ? <p role="alert">{error}</p> : !url ? <small>Открываем…</small> : <>
        {/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type) && <img src={url} alt={file.name} />}
        {file.type.startsWith('video/') && <video controls playsInline preload="metadata" src={url} />}
        {file.type.startsWith('audio/') && <audio controls preload="metadata" src={url} />}
        {text && <p>{text}</p>}
        <a href={url} download={file.name}><Download size={16} />Скачать файл</a>
      </>}
    </div>}
  </div>;
}
export function Attachments({ files = [] }) {
  return files.length > 0 && <div className="train-files" aria-label="Вложения">{files.map(file => <Attachment key={file.id} file={file} />)}</div>;
}
export function FilePicker({ files, onChange, label = 'Прикрепить файлы' }) {
  return <div className="train-upload"><label><Paperclip size={17} />{label}
    <input type="file" multiple aria-label={label} onChange={event => {
      const chosen = Array.from(event.target.files);
      onChange([...files, ...chosen.filter(file => !files.some(f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified))]);
      event.target.value = '';
    }} /></label>
    {files.map((file, index) => <div key={index}><span>{file.name} · {sizeLabel(file.size)}</span><button type="button" aria-label={'Убрать ' + file.name} onClick={() => onChange(files.filter((_,i) => i !== index))}><X size={16} /></button></div>)}
  </div>;
}
