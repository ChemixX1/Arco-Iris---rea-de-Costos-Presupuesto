import { useEffect, useRef, useState, type DragEvent } from 'react';
import {
  Activity, ArrowRight, ArrowUpRight, Check, CircleAlert, Files, FolderOpen,
  LoaderCircle, Plus, RotateCw, X,
} from 'lucide-react';
import '@fontsource/anta/400.css';
import { FileArt } from './FileArt';
import { QuoteHistory } from './QuoteHistory';
import { defaults, QuoteSettings } from './QuoteSettings';
import './quotes.css';

interface Entry {
  file: File;
  state: 'pending' | 'reading' | 'done' | 'error';
  error?: string;
}

function fileSize(bytes: number) {
  return bytes < 1048576 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
}

function FilePicker({ pdf, disabled, onSelect }: {
  pdf: boolean; disabled: boolean; onSelect: (files: File[], pdf: boolean) => void;
}) {
  const [drag, setDrag] = useState(false);
  const label = pdf ? 'Cargar PDF' : 'Cargar Excel';
  function drop(event: DragEvent) {
    event.preventDefault();
    setDrag(false);
    if (!disabled) onSelect(Array.from(event.dataTransfer.files), pdf);
  }
  return (
    <label className={`qt-picker ${pdf ? 'qt-pdf' : 'qt-excel'}${drag ? ' is-dragging' : ''}`}
      onDragOver={event => {
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
        setDrag(!disabled);
      }}
      onDragLeave={() => setDrag(false)} onDrop={drop}>
      <input type="file" aria-label={label} multiple accept={pdf ? '.pdf' : '.xlsx,.xlsm'} disabled={disabled}
        onChange={event => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length) onSelect(files, pdf);
        }} />
      <FileArt pdf={pdf} />
      <span className="qt-select"><Plus size={17} /> {label}</span>
      <span className="qt-hint">{drag ? 'Suelta aquí' : pdf ? 'Arrastra archivos .pdf' : 'Arrastra archivos .xlsx o .xlsm'}</span>
    </label>
  );
}

function ProgressRing({ value, running }: { value: number; running: boolean }) {
  return (
    <div className={`qt-ring${running ? ' is-running' : ''}`} role="progressbar"
      aria-label="Avance de la revisión" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <svg viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r="77" strokeWidth="4" strokeDasharray="1 7.0634" opacity=".21" />
        <circle cx="80" cy="80" r="65" strokeWidth="10" opacity={value || running ? '.08' : '1'} />
        <circle cx="80" cy="80" r="65" strokeWidth="10" strokeLinecap="round" className="qt-progress"
          pathLength="100" strokeDasharray="100" strokeDashoffset={100 - (value || (running ? 18 : 0))} transform="rotate(-90 80 80)" />
      </svg>
      <span>{value}<span>%</span></span>
    </div>
  );
}

const desktopMessage = 'Abre la aplicación de escritorio para procesar archivos y consultar los informes.';

export function QuotesView({ active }: { active: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  const queueRef = useRef<HTMLUListElement>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [options, setOptions] = useState(defaults);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const count = entries.length;
  const completed = entries.filter(item => item.state === 'done').length;
  const failures = entries.filter(item => item.state === 'error').length;
  const reading = entries.some(item => item.state === 'reading');
  const success = !!count && completed === count && !running;
  const progress = count ? Math.floor((completed + failures + (reading ? 0.5 : 0)) * 100 / count) : 0;
  const status = running ? `${reading ? 'Leyendo' : 'Preparando'} ${Math.min(count, completed + failures + 1)}/${count}`
    : success ? 'Completado' : failures ? (completed ? `Parcial · ${completed}/${count}` : 'Con errores') : count ? 'Listo' : 'En espera';

  useEffect(() => {
    if (active) panel.current?.parentElement?.scrollTo(0, 0);
  }, [active, message]);

  useEffect(() => {
    const current = queueRef.current?.querySelector<HTMLElement>(running ? '[data-state="reading"]' : '[data-state="error"]');
    const scrollOptions = { block: 'nearest', container: 'nearest' } as const;
    current?.scrollIntoView(scrollOptions);
  }, [entries, running]);

  function selectFiles(files: File[], pdf: boolean) {
    if (running) return;
    const selected = success ? [] : [...entries];
    const rejected = new Set<string>();
    for (const file of files) {
      if (!(pdf ? /\.pdf$/i : /\.xls[mx]$/i).test(file.name) || file.name.startsWith('~$')) {
        rejected.add(pdf ? 'Selecciona archivos PDF.' : 'Selecciona libros XLSX o XLSM.');
      } else if (selected.some(item => item.file.name.toLowerCase() === file.name.toLowerCase())) {
        rejected.add('Ya hay un archivo con ese nombre. Quítalo para sustituirlo.');
      } else {
        selected.push({ file, state: 'pending' });
      }
    }
    if (selected.length) setEntries(selected);
    setMessage([...rejected].join(' '));
  }

  async function open(id?: string) {
    if (!window.electronAPI?.quotes) return setMessage(desktopMessage);
    setMessage('');
    try {
      await window.electronAPI.quotes.open(id);
    } catch {
      setMessage(id ? 'El informe no está disponible. Actualiza el historial.' : 'No se pudo abrir la carpeta de informes.');
    }
  }

  async function processFiles() {
    const api = window.electronAPI?.quotes;
    if (!api) return setMessage(desktopMessage);
    if (!entries.length || running) return;
    setMessage('');
    setRunning(true);
    const queue = entries.map<Entry>(item => item.state === 'done' ? item : { file: item.file, state: 'pending' });
    setEntries(queue);
    for (const { file, state } of queue) {
      if (state === 'done') continue;
      const update = (next: Entry['state'], error?: string) => {
        setEntries(prev => prev.map(item => item.file === file ? { file, state: next, error } : item));
      };
      try {
        await api.process(file, options, () => update('reading'));
        update('done');
      } catch (error) {
        const detail = error instanceof Error ? error.message.replace(/^.*?Error: /, '') : '';
        update('error', detail || 'No se pudo procesar el archivo.');
      }
    }
    setRunning(false);
    setRevision(value => value + 1);
  }

  if (!active) return null;
  return (
    <div ref={panel} className="qt" onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
      <div className="qt-row qt-header">
        <h1>Cotizaciones</h1>
        <button className="qt-folder" onClick={() => open()}><FolderOpen size={18} /> Carpeta de informes</button>
      </div>

      {message && (
        <div className="qt-row qt-warning" role="alert">
          <CircleAlert size={17} /> <span>{message}</span>
          <button className="qt-icon" aria-label="Cerrar aviso" onClick={() => setMessage('')}><X size={16} /></button>
        </div>
      )}

      <div className="qt-grid">
        <section className={`qt-panel qt-files${count ? ' has-files' : ''}`} aria-labelledby="qt-files-title">
          <div className="qt-row">
            <h2 id="qt-files-title"><Files />Archivos {count > 0 && <span className="qt-count">{count}</span>}</h2>
            <QuoteSettings options={options} disabled={running} onSave={setOptions} />
          </div>
          <div className="qt-pickers">
            <FilePicker pdf disabled={running} onSelect={selectFiles} />
            <FilePicker pdf={false} disabled={running} onSelect={selectFiles} />
          </div>
          {count > 0 && (
            <>
              <ul className="qt-queue light-scroll" ref={queueRef}>
                {entries.map(({ file, state, error }) => (
                  <li key={file.name} data-state={state}>
                    <FileArt small pdf={/\.pdf$/i.test(file.name)} />
                    <div className="qt-file-info">
                      <span title={file.name}>{file.name}</span>
                      {error && <p role="alert">{error}</p>}
                    </div>
                    <span className="qt-size">{fileSize(file.size)}</span>
                    {state === 'reading' && <LoaderCircle className="qt-spin" size={17} aria-label="Leyendo" />}
                    {state === 'done' && <Check size={18} color="#138457" aria-label="Informe generado" />}
                    {!running && <button className="qt-icon" aria-label={`Quitar ${file.name}`}
                      onClick={() => { setEntries(entries.filter(item => item.file !== file)); setMessage(''); }}>
                      <X size={16} />
                    </button>}
                  </li>
                ))}
              </ul>
              <button className="qt-clear" disabled={running} onClick={() => { setEntries([]); setMessage(''); }}>
                {success ? 'Nueva carga' : 'Limpiar selección'}
              </button>
            </>
          )}
        </section>

        <section className="qt-panel qt-state" aria-labelledby="qt-state-title">
          <div className="qt-row">
            <h2 id="qt-state-title"><Activity />Estado</h2>
            <span role="status" className="qt-badge" data-state={running ? 'busy' : failures ? 'error' : count ? 'ready' : 'idle'}>
              {status}
            </span>
          </div>
          <ProgressRing value={progress} running={running} />
          {success ? (
            <button className="qt-primary" onClick={() => open(count === 1 ? entries[0].file.name + '.html' : undefined)}>
              {count === 1 ? 'Abrir informe' : 'Abrir informes'} <ArrowUpRight size={18} />
            </button>
          ) : (
            <button className="qt-primary" disabled={!count || running} onClick={processFiles}>
              {running ? 'Procesando…' : failures ? 'Reintentar' : 'Procesar archivos'}
              {!running && (failures ? <RotateCw size={17} /> : <ArrowRight size={18} />)}
            </button>
          )}
        </section>
      </div>
      <QuoteHistory revision={revision} open={open} />
    </div>
  );
}
