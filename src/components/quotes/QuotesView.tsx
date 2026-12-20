import { useEffect, useRef, useState, type DragEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight, ArrowUp, Check, CircleAlert, CloudUpload,
  LoaderCircle, Plus, RotateCw, X,
} from 'lucide-react';
import '@fontsource/anta/400.css';
import '@fontsource/montserrat/600.css';
import { QuoteFilePreview } from './QuoteFilePreview';
import { QuoteReviewDialog } from './QuoteReviewDialog';
import { QuoteSend } from './QuoteSend';
import type { QuoteErpMode, QuoteOptions, QuotePreview, Rates, RequiredQuoteOptions, QuoteReview, QuoteResolution, QuoteModalOptions } from '../../quotes';
import { excelExtensions, isExcel } from '../../quotes';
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
  error?: string;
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
      <FileArt pdf={pdf} />
      <span className="qt-select"><Plus size={17} /> {label}</span>
    </div>
  );
}

function AssistantPreview({ working }: { working: boolean }) {
  return (
    <aside className="qt-assistant" aria-labelledby="qt-assistant-title">
      <h2 id="qt-assistant-title">Asistente IA</h2>
      <span className="qt-mascot" data-working={working} role="img"
        aria-label={working ? 'Mascota de Codex trabajando' : 'Mascota de Codex'} />
      <div className="qt-prompt">
        <input disabled placeholder="Pregunta sobre tu cotización…" aria-label="Pregunta al asistente" />
        <button type="button" disabled aria-label="Enviar pregunta"><ArrowUp size={18} /></button>
      </div>
    </aside>
  );
}

function ProgressRing({ value, running }: { value: number; running: boolean }) {
  return (
    <div className={`qt-ring${running ? ' is-running' : ''}`} role="progressbar"
      aria-label="Avance de la revisión" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <div className="qt-orbit" aria-hidden="true" />
      <span>{value}<span>%</span></span>
    </div>
  );
}

const desktopMessage = 'Abre la aplicación de escritorio para procesar archivos y consultar los informes.';

export function QuotesView({ active }: { active: boolean }) {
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
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [pendingOptions, setPendingOptions] = useState<(Attempt & {required: RequiredQuoteOptions}) | null>(null);
  const [review, setReview] = useState<(Attempt & {data: QuoteReview}) | null>(null);
  const [running, setRunning] = useState(false);
  const [ruc,setRuc] = useState('');
  const [plan,setPlan] = useState<{file:File;data:QuotePreview}|null>(null);
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);

  const count = entries.length;
  const kept = entries.filter(item => item.state === 'kept').length;
  const completed = kept + entries.filter(item => item.state === 'done').length;
  const failures = entries.filter(item => item.state === 'error').length;
  const reading = entries.find(item => item.state === 'reading');
  const success = !!count && completed === count && !running;
  const progress = count ? Math.floor((completed + failures + (reading ? 0.5 : 0)) * 100 / count) : 0;
  const status = running ? `${reading ? 'Leyendo' : 'Preparando'} ${Math.min(count, completed + failures + 1)}/${count}`
    : success ? (kept === count ? 'Sin cambios' : kept ? 'Completado' : 'Registrado') : failures ? (completed ? `Parcial · ${completed}/${count}` : 'Con errores') : count ? 'Listo' : 'En espera';

  useEffect(() => {
    if (active) panel.current?.parentElement?.scrollTo(0, 0);
  }, [active, message]);

  useEffect(() => {
    const current = queueRef.current?.querySelector<HTMLElement>(running ? '[data-state="reading"]' : '[data-state="error"]');
    const scrollOptions = { block: 'nearest', container: 'nearest' } as const;
    current?.scrollIntoView(scrollOptions);
  }, [entries, running]);

  function removeFile(file: File) {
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
      setEntries(selected);
      if (success || !erpCode.trim() || selected.length > 1) setErpCode(selected.length === 1 ? detectedCode : '');
    }
    setMessage([...rejected].join(' '));
  }

  function update(file:File,state:Entry['state'],error?:string,receipt?:string) {
    setEntries(prev=>prev.map(item=>item.file===file?{file,state,error,receipt}:item));
  }

  function detail(err:unknown) {
    return err instanceof Error ? err.message.replace(/^.*?Error: /, '') : 'No se pudo consultar el ERP.';
  }

  async function prepare(file:File, settings = defaults, resolution?: QuoteResolution) {
    const api=window.electronAPI?.quotes;
    if (!api) return setMessage(desktopMessage);
    if (running || plan) return;
    if (mode==='completar' && erpCode.trim() && !validErpCode(erpCode)) {
      setMessage('Revisa el código ERP.');
      codeInputRef.current?.focus();
      return;
    }
    if (mode==='crear' && (!validPercent(overheadPct) || !validPercent(profitPct))) {
      setMessage('Gastos generales y utilidad deben ser porcentajes entre 0 y 100.');
      return;
    }
    const options:QuoteOptions={
      ...settings,resolution,mode,erpCode:mode==='completar'?erpCode.trim():'', ruc:mode==='crear'?ruc.trim():'',
      requester:requester.trim(), paymentCondition:paymentCondition.trim(),
      overheadPct:overheadPct.trim(),profitPct:profitPct.trim(),
    };
    setMessage('');
    setRunning(true);
    update(file,'reading');
    try {
      const data=await api.prepare(file,options);
      if ('required' in data) {
        update(file,'pending');
        setPendingOptions({ file, settings, resolution, required: data.required });
        return;
      }
      if ('review' in data) {
        update(file,'pending');
        setReview({ file, settings, data: data.review });
        return;
      }
      if (data.previous === data.count) {
        update(file, data.kept ? 'kept' : 'done', undefined, data.code);
        setErpCode('');
      } else {
        update(file, 'pending');
      }
      setPlan({file,data});
    } catch(err) {
      update(file,'error',detail(err));
    } finally {setRunning(false);}
  }

  async function send(rates:Rates) {
    const api=window.electronAPI?.quotes;
    if(!api || !plan || running) return;
    const {file,data}=plan;
    setRunning(true);
    update(file,'reading');
    try{
      const receipt=await api.send(data.token,rates);
      if(!receipt.verified) throw new Error('El ERP no confirmó el registro.');
      update(file,'done',undefined,receipt.code);
      setRevision(v=>v+1);
      setErpCode('');
    } catch(err){
      update(file,'error',detail(err));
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

      {message && (
        <div className="qt-row qt-warning" role="alert">
          <CircleAlert size={17} /> <span>{message}</span>
          <button className="qt-icon" aria-label="Cerrar aviso" onClick={() => setMessage('')}><X size={16} /></button>
        </div>
      )}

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
          <AssistantPreview working={running} />
        </div>
        {count > 0 && (
          <ul className="qt-queue light-scroll" ref={queueRef}>
            {entries.map(({ file, state, error, receipt }) => (
              <li key={file.name} data-state={state}>
                <button type="button" className="qt-preview-trigger" disabled={running}
                  aria-label={`Previsualizar ${file.name}`} onClick={() => setPreviewFile(file)}>
                  <FileArt small pdf={/\.pdf$/i.test(file.name)} />
                  <span className="qt-file-info">
                    <span title={file.name}>{file.name}</span>
                    {error && <span role="alert">{error}</span>}
                  </span>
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

      <section className="qt-state" aria-labelledby="qt-state-title">
        <ProgressRing value={progress} running={running} />
        <div className="qt-state-info">
          <div className="qt-row">
            <h2 id="qt-state-title">Estado de carga</h2>
            <span role="status" className="qt-badge" data-state={running ? 'busy' : failures ? 'error' : count ? 'ready' : 'idle'}>
              {status}
            </span>
          </div>
          <p>{!count ? 'Selecciona un PDF o Excel para empezar.'
            : reading ? reading.file.name
            : `Archivos revisados · ${completed + failures} de ${count}${failures ? ` · ${failures} con error` : ''}`}</p>
        </div>
        {success ? <button className="qt-primary" onClick={()=>{setEntries([]);setErpCode('');setMessage('');}}>
          Nueva carga <Plus size={17}/></button> :
          <button className="qt-primary" disabled={!next || running} onClick={()=>next && prepare(next.file)}>
            {running ? (plan?'Enviando…':'Preparando…') : retrying ? 'Reintentar' : 'Preparar envío'}
            {!running && (retrying ? <RotateCw size={17}/> : <ArrowRight size={18}/>)}
          </button>}
      </section>
      <QuoteHistory revision={revision} disabled={running} select={code=>{
        setMode('completar'); setErpCode(code.replace(/^CS-001-/,''));
        setMessage(''); codeInputRef.current?.focus();
        panel.current?.parentElement?.scrollTo(0,0);
      }}/>
      {previewFile && <QuoteFilePreview file={previewFile} close={() => setPreviewFile(null)} />}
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
