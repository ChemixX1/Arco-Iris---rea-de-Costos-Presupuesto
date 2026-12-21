import { useEffect, useRef, useState, type DragEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check, CloudUpload,
  LoaderCircle, Plus, RotateCw, X,
} from 'lucide-react';
import '@fontsource/montserrat/600.css';
import { QuoteFilePreview } from './QuoteFilePreview';
import { QuoteAssistant } from './QuoteAssistant';
import { QuoteNotices, useQuoteError } from './QuoteNotices';
import { useQuoteHelp } from './quoteHelp';
import { QuoteActivity, useQuoteActivity } from './QuoteActivity';
import { QuoteProgress } from './QuoteProgress';
import { QuoteReviewDialog } from './QuoteReviewDialog';
import { QuoteSend } from './QuoteSend';
import type { QuoteErpMode, QuoteOptions, QuotePreview, Rates, RequiredQuoteOptions, QuoteReview, QuoteResolution, QuoteModalOptions } from '../../quotes';
import { excelExtensions, isExcel, isMissingConnector } from '../../quotes';
import { FileArt } from './FileArt';
import { QuoteHistory } from './QuoteHistory';
import { defaults, QuoteSettings } from './QuoteSettings';
import excelIcon from '../../assets/excel.svg';
import uploadIcon from '../../assets/quote-upload.svg';
import '../../assets/fonts/google-sans/google-sans.css';
import './quotes.css';

interface Attempt {
  file: File;
  settings: QuoteModalOptions;
  resolution?: QuoteResolution;
}

interface Entry {
  file: File;
  state: 'pending' | 'reading' | 'done' | 'kept' | 'error';
  receipt?: string;
}

function fileSize(bytes: number) {
  return bytes < 1048576 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
}

function validPercent(raw: string) {
  const clean = raw.trim().replace(',', '.');
  if (!clean) return true;
  return /^\d{1,3}(\.\d{1,4})?$/.test(clean) && Number(clean) >= 0 && Number(clean) <= 100;
}

function validErpCode(raw: string) {
  return /^(?:\d{1,6}|CS-\d+-\d{1,6})$/i.test(raw.trim());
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
    <div className={`qt-picker ${pdf ? 'qt-pdf' : 'qt-excel'}${drag ? ' is-dragging' : ''}`}
      onDragOver={event => {
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
        setDrag(!disabled);
      }}
      onDragLeave={() => setDrag(false)} onDrop={drop}>
      <input type="file" aria-label={label} title={label} multiple accept={pdf ? '.pdf' : excelExtensions.join(',')} disabled={disabled}
        onChange={event => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length) onSelect(files, pdf);
        }} />
      <div className="qt-picker-face">
        <FileArt pdf={pdf} />
        <span className="qt-select"><Plus size={17} /> {label}</span>
      </div>
    </div>
  );
}

const desktopMessage = 'Abre la aplicación de escritorio para procesar archivos y consultar los informes.';

export function QuotesView({ active }: { active: boolean }) {
  return <QuoteNotices active={active}><QuotesPanel active={active} /></QuoteNotices>;
}

function QuotesPanel({ active }: { active: boolean }) {
  const notify = useQuoteError();
  const panel = useRef<HTMLDivElement>(null);
  const queueRef = useRef<HTMLUListElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<QuoteErpMode>('completar');
  const [erpCode, setErpCode] = useState('');
  const [requester, setRequester] = useState('');
  const [paymentCondition, setPaymentCondition] = useState('');
  const [overheadPct, setOverheadPct] = useState('');
  const [profitPct, setProfitPct] = useState('');

  const [entries, setEntries] = useState<Entry[]>([]);
  const activity = useQuoteActivity();
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [previewNames, setPreviewNames] = useState({ pdf: '', excel: '' });
  const [pendingOptions, setPendingOptions] = useState<(Attempt & {required: RequiredQuoteOptions}) | null>(null);
  const [review, setReview] = useState<(Attempt & {data: QuoteReview}) | null>(null);
  const [running, setRunning] = useState(false);
  const [ruc,setRuc] = useState('');
  const [plan,setPlan] = useState<{file:File;data:QuotePreview}|null>(null);
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const failedStep = activity.rows.find(row => row.state === 'error');
  const help = useQuoteHelp(
    message ? 'parameters' : failedStep?.key ?? 'analyze',
    active ? message || failedStep?.error : undefined,
    message ? undefined : activity.file,
  );

  // Solo se conserva un visor por formato. Quitar el archivo desmonta su visor.
  const previews = (['pdf', 'excel'] as const).map(kind => {
    const files = entries.filter(({ file }) => isExcel(file.name) === (kind === 'excel'));
    return (files.find(({ file }) => file.name === previewNames[kind]) ?? files[0])?.file;
  });

  const count = entries.length;
  const completed = entries.filter(item => item.state === 'kept' || item.state === 'done').length;
  const success = !!count && completed === count && !running;
  const current = entries.find(item => item.file === activity.file);
  const partial = current && current.state !== 'done' && current.state !== 'kept' ? activity.fraction : 0;
  const progress = count ? Math.floor((completed + partial) * 100 / count) : 0;

  useEffect(() => {
    if (active) panel.current?.parentElement?.scrollTo(0, 0);
  }, [active]);

  function warn(text: string) {
    setMessage(text);
    notify(text);
  }

  useEffect(() => {
    const current = queueRef.current?.querySelector<HTMLElement>(running ? '[data-state="reading"]' : '[data-state="error"]');
    const scrollOptions = { block: 'nearest', container: 'nearest' } as const;
    current?.scrollIntoView(scrollOptions);
  }, [entries, running]);

  function warmPreview(file: File) {
    if (previews.includes(file)) return;
    const kind = isExcel(file.name) ? 'excel' : 'pdf';
    setPreviewNames(current => ({ ...current, [kind]: file.name }));
  }

  function removeFile(file: File) {
    if (activity.file === file) activity.reset();
    setEntries(items => items.filter(item => item.file !== file));
    setErpCode('');
    setMessage('');
  }

  function selectFiles(files: File[], pdf: boolean) {
    if (running) return;
    const selected = success ? [] : [...entries];
    const rejected = new Set<string>();
    let detectedCode = '';
    for (const file of files) {
      if (!(pdf ? /\.pdf$/i.test(file.name) : isExcel(file.name)) || file.name.startsWith('~$')) {
        rejected.add(pdf ? 'Selecciona archivos PDF.' : 'Selecciona un libro de Excel.');
      } else if (selected.some(item => item.file.name.toLowerCase() === file.name.toLowerCase())) {
        rejected.add('Ya hay un archivo con ese nombre. Quítalo para sustituirlo.');
      } else {
        selected.push({ file, state: 'pending' });
        if (!detectedCode) {
          const match = file.name.match(/(?:^|[^a-z0-9])CS-(\d+)-(\d{1,6})(?![a-z0-9])/i);
          if (match) {
            const number = match[2].padStart(6, '0');
            detectedCode = match[1] === '001' ? number : 'CS-' + match[1] + '-' + number;
          }
        }
      }
    }
    if (selected.length) {
      if (success) activity.reset();
      setEntries(selected);
      if (success || !erpCode.trim() || selected.length > 1) setErpCode(selected.length === 1 ? detectedCode : '');
    }
    warn([...rejected].join(' '));
  }

  function update(file: File, state: Entry['state'], receipt?: string) {
    setEntries(prev => prev.map(item => item.file === file ? { file, state, receipt } : item));
  }

  function detail(err:unknown) {
    const text = err instanceof Error ? err.message.replace(/^.*?Error: /, '') : 'No se pudo consultar el ERP.';
    return isMissingConnector(text) ? 'El envío al ERP no está disponible. No se envió la cotización.' : text;
  }

  async function prepare(file:File, settings = defaults, resolution?: QuoteResolution) {
    const api=window.electronAPI?.quotes;
    if (!api) return warn(desktopMessage);
    if (running || plan) return;
    if (mode==='completar' && erpCode.trim() && !validErpCode(erpCode)) {
      warn('Revisa el código ERP.');
      codeInputRef.current?.focus({ preventScroll: true });
      return;
    }
    if (mode==='crear' && (!validPercent(overheadPct) || !validPercent(profitPct))) {
      warn('Gastos generales y utilidad deben ser porcentajes entre 0 y 100.');
      return;
    }
    const options:QuoteOptions={
      ...settings,resolution,mode,erpCode:mode==='completar'?erpCode.trim():'', ruc:mode==='crear'?ruc.trim():'',
      requester:requester.trim(), paymentCondition:paymentCondition.trim(),
      overheadPct:overheadPct.trim(),profitPct:profitPct.trim(),
    };
    setMessage('');
    setRunning(true);
    activity.start(file);
    update(file,'reading');
    try {
      const data=await api.prepare(file,options);
      if ('required' in data) {
        activity.advance('structure', 'paused', 'Completar datos de la cotización');
        update(file,'pending');
        setPendingOptions({ file, settings, resolution, required: data.required });
        return;
      }
      if ('review' in data) {
        activity.advance('erp', 'paused', 'Revisar coincidencias con el ERP');
        update(file,'pending');
        setReview({ file, settings, data: data.review });
        return;
      }
      if (data.previous === data.count) {
        activity.advance('send', 'skipped', 'Cotización ya registrada');
        update(file, data.kept ? 'kept' : 'done', data.code);
        setErpCode('');
      } else {
        activity.advance('send', 'paused');
        update(file, 'pending');
      }
      setPlan({file,data});
    } catch(err) {
      const reason = detail(err);
      activity.fail(reason);
      notify(reason);
      update(file,'error');
    } finally {setRunning(false);}
  }

  async function send(rates:Rates) {
    const api=window.electronAPI?.quotes;
    if(!api || !plan || running) return;
    const {file,data}=plan;
    setRunning(true);
    activity.advance('send');
    update(file,'reading');
    try{
      const receipt=await api.send(data.token,rates);
      if(!receipt.verified) throw new Error('El ERP no confirmó el registro.');
      activity.advance('send', 'done');
      update(file,'done',receipt.code);
      setRevision(v=>v+1);
      setErpCode('');
    } catch(err){
      const reason = detail(err);
      activity.fail(reason);
      notify(reason);
      update(file,'error');
    } finally {
      setRunning(false);
      setPlan(null);
    }
  }

  const next=entries.find(entry=>entry.state==='pending') ?? entries.find(entry=>entry.state==='error');
  const retrying = next?.state === 'error';
  useEffect(()=>{
    if (!active) setPreviewFile(null);
    if(!active && !running) {
      setPlan(null);
      setReview(null);
      setPendingOptions(null);
    }
  },[active,running]);

  if (!active) return null;
  return (
    <div ref={panel} className="qt" onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
      <div className="qt-header">
        <h1><img src={uploadIcon} alt="" draggable={false} />Subir Cotización</h1>
        <div className="qt-mode-switch" role="group" aria-label="Modo de carga ERP">
          {([
            { id: 'crear', label: 'Crear' },
            { id: 'completar', label: 'Completar' },
          ] as const).map(item => {
            const selected = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={running}
                aria-pressed={selected}
                className={`qt-mode-btn${selected ? ' is-selected' : ''}`}
                onClick={() => setMode(item.id)}
              >
                {selected && (
                  <motion.span
                    layoutId="qt-erp-mode-pill"
                    className="qt-mode-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
                  />
                )}
                <span className="qt-mode-label">{item.label}</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="qt-folder qt-explore" title="Explorar archivos Excel generados para la lectura">
          <img src={excelIcon} alt="" width={18} height={18} draggable={false} />
          Explorar archivos
        </button>
      </div>

      {/* Contenedor horizontal superior a todo el ancho con subcontenedores de destino ERP */}
      <motion.section
        layout
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className={`qt-panel qt-erp-bar${mode === 'completar' ? ' is-completar' : ''}`}
        aria-label="Datos de destino ERP"
      >
        <div className={`qt-erp-fields${mode === 'completar' ? ' is-single' : ''}`}>
          {/* Subcontenedor principal obligatorio: Código ERP */}
          <label className="qt-subbox qt-subbox-code">
            <svg className="qt-subbox-stroke" aria-hidden="true">
              <rect x="1" y="1" rx="12" ry="12" pathLength="100" />
            </svg>
            <span className="qt-subbox-title">
              {mode==='completar'?'Código':'RUC'} <span className="qt-req-tag">{mode==='completar'?'Destino ERP':'Cliente'}</span>
            </span>
            <input
              ref={codeInputRef}
              type="text"
              disabled={running}
              maxLength={mode==='completar'?18:11}
              placeholder={mode==='completar'?'000000':'RUC'}
              value={mode==='completar'?erpCode:ruc}
              onChange={e => mode==='completar'?setErpCode(e.target.value.toUpperCase()):setRuc(e.target.value.replace(/\D/g,''))}
            />
          </label>

          {/* Campos opcionales exclusivos del modo Crear */}
          <AnimatePresence initial={false} mode="popLayout">
            {mode === 'crear' && (
              <motion.div
                key="crear-extra-fields"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="qt-erp-extras"
              >
                <label className="qt-subbox">
                  <svg className="qt-subbox-stroke" aria-hidden="true">
                    <rect x="1" y="1" rx="12" ry="12" pathLength="100" />
                  </svg>
                  <span className="qt-subbox-title">Solicitante</span>
                  <input
                    type="text"
                    disabled={running}
                    placeholder="Opcional"
                    value={requester}
                    onChange={e => setRequester(e.target.value.toLocaleUpperCase('es-PE'))}
                  />
                </label>

                <label className="qt-subbox">
                  <svg className="qt-subbox-stroke" aria-hidden="true">
                    <rect x="1" y="1" rx="12" ry="12" pathLength="100" />
                  </svg>
                  <span className="qt-subbox-title">Condición de Pago</span>
                  <input
                    type="text"
                    disabled={running}
                    placeholder="Opcional"
                    value={paymentCondition}
                    onChange={e => setPaymentCondition(e.target.value.toLocaleUpperCase('es-PE'))}
                  />
                </label>

                <label className="qt-subbox qt-subbox-pct">
                  <svg className="qt-subbox-stroke" aria-hidden="true">
                    <rect x="1" y="1" rx="12" ry="12" pathLength="100" />
                  </svg>
                  <span className="qt-subbox-title">Gastos Generales</span>
                  <div className="qt-pct-wrap">
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={running}
                      maxLength={6}
                      placeholder="0"
                      aria-invalid={!validPercent(overheadPct)}
                      value={overheadPct}
                      onChange={e => setOverheadPct(e.target.value)}
                    />
                    <span>%</span>
                  </div>
                </label>

                <label className="qt-subbox qt-subbox-pct">
                  <svg className="qt-subbox-stroke" aria-hidden="true">
                    <rect x="1" y="1" rx="12" ry="12" pathLength="100" />
                  </svg>
                  <span className="qt-subbox-title">Utilidad</span>
                  <div className="qt-pct-wrap">
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={running}
                      maxLength={6}
                      placeholder="0"
                      aria-invalid={!validPercent(profitPct)}
                      value={profitPct}
                      onChange={e => setProfitPct(e.target.value)}
                    />
                    <span>%</span>
                  </div>
                </label>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.section>

      <section className="qt-panel qt-files" aria-labelledby="qt-files-title">
        <h2 id="qt-files-title">
          Selecciona tu archivo
          {count > 1 && <span className="qt-count">{count}</span>}
        </h2>
        <div className="qt-pickers">
          <FilePicker pdf disabled={running} onSelect={selectFiles} />
          <FilePicker pdf={false} disabled={running} onSelect={selectFiles} />
          <QuoteAssistant working={running} help={help} />
        </div>
        {count > 0 && (
          <ul className="qt-queue light-scroll" ref={queueRef}>
            {entries.map(({ file, state, receipt }) => (
              <li key={file.name} data-state={state}>
                <button type="button" className="qt-preview-trigger" disabled={running}
                  aria-label={`Previsualizar ${file.name}`}
                  onPointerEnter={() => warmPreview(file)} onFocus={() => warmPreview(file)}
                  onClick={() => { warmPreview(file); setPreviewFile(file); }}>
                  <FileArt small pdf={/\.pdf$/i.test(file.name)} />
                  <span className="qt-file-info" title={file.name}>{file.name}</span>
                  <span className="qt-size">{fileSize(file.size)}</span>
                </button>
                {state === 'reading' && <LoaderCircle className="qt-spin" size={17} aria-label="Leyendo" />}
                {receipt && <b className="qt-erp-code">{receipt}</b>}
                {state === 'done' && <Check size={18} color="#138457" aria-label="Registrada en el ERP" />}
                {state === 'kept' && <span className="qt-size">Sin cambios</span>}
                {(state === 'pending' || state === 'error') && count > 1 && <button className="qt-icon" disabled={running}
                  aria-label="Preparar envío" onClick={()=>prepare(file)}><CloudUpload size={18}/></button>}
                {!running && <button className="qt-icon qt-remove" aria-label={`Quitar ${file.name}`}
                  onClick={() => removeFile(file)}>
                  <X size={18} strokeWidth={3} />
                </button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="qt-state" aria-label="Carga de cotizaciones">
        <QuoteProgress value={progress} />
        <QuoteActivity rows={activity.rows} file={activity.file} />
        <div className="qt-state-actions">
          {success ? <button className="qt-primary" onClick={() => {
            activity.reset(); setEntries([]); setErpCode(''); setMessage('');
          }}>
            Nueva carga <Plus size={17}/></button> :
            <button className="qt-primary" disabled={!next || running} onClick={()=>next && prepare(next.file)}>
              {running ? (plan?'Enviando…':'Preparando…') : retrying ? 'Reintentar' : 'Preparar envío'}
              {!running && retrying && <RotateCw size={17}/>}
            </button>}
        </div>
      </section>
      <QuoteHistory revision={revision} disabled={running} select={code=>{
        setMode('completar'); setErpCode(code.replace(/^CS-001-/,''));
        setMessage(''); codeInputRef.current?.focus();
        panel.current?.parentElement?.scrollTo(0,0);
      }}/>
      {previews.map(file => file && (
        <QuoteFilePreview key={file.name} file={file} open={previewFile === file} close={() => setPreviewFile(null)} />
      ))}
      {pendingOptions && <QuoteSettings options={pendingOptions.settings} required={pendingOptions.required}
        onClose={() => setPendingOptions(null)}
        onSave={nextOptions => {
          setPendingOptions(null);
          void prepare(pendingOptions.file, nextOptions, pendingOptions.resolution);
        }} />}
      {review && <QuoteReviewDialog review={review.data} fileName={review.file.name}
        close={() => setReview(null)}
        confirm={resolution => {
          setReview(null);
          void prepare(review.file, review.settings, resolution);
        }} />}
      {plan && <QuoteSend data={plan.data} busy={running} send={send} close={()=>setPlan(null)}/>}
    </div>
  );
}
