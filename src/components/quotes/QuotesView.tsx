import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check, CloudUpload,
  LoaderCircle, Plus, RotateCw, SquarePen, X,
} from 'lucide-react';
import '@fontsource/montserrat/600.css';
import { QuoteFilePreview } from './QuoteFilePreview';
import { QuoteAssistant } from './QuoteAssistant';
import { QuoteNotices, useQuoteAdvice, useQuoteError } from './QuoteNotices';
import { useQuoteHelp } from './quoteHelp';
import { LocalSummary, QuoteActivity, RepairSummary, useQuoteActivity } from './QuoteActivity';
import { QuoteUpload, type UploadPhase } from './QuoteUpload';
import { QuoteProgress } from './QuoteProgress';
import { QuoteCompleteDialog, QuoteFlowDialog } from './QuoteFlowDialog';
import type { QuoteOptions, QuotePreview, Rates, RequiredQuoteOptions, QuoteResolution, QuoteModalOptions, LineChoice } from '../../quotes';
import { activeEntry, addEntry, emptyDestination, validRate, type Entry } from './quoteQueue';
import { excelExtensions, isExcel, isMissingConnector } from '../../quotes';
import { FileArt } from './FileArt';
import { FilePicker } from './FilePicker';
import { QuoteHistory } from './QuoteHistory';
import { defaults } from './QuoteSettings';
import uploadIcon from '../../assets/quote-upload.svg';
import '../../assets/fonts/google-sans/google-sans.css';
import './quotes.css';

interface Attempt {
  file: File;
  settings: QuoteModalOptions;
  resolution?: QuoteResolution;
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

const desktopMessage = 'Abre la aplicación de escritorio para procesar archivos y consultar los informes.';

export function QuotesView({ active }: { active: boolean }) {
  return <QuoteNotices active={active}><QuotesPanel active={active} /></QuoteNotices>;
}

function QuotesPanel({ active }: { active: boolean }) {
  const notify = useQuoteError();
  const panel = useRef<HTMLDivElement>(null);
  const queueRef = useRef<HTMLUListElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const rateInputRef = useRef<HTMLInputElement>(null);

  const picker = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(() => emptyDestination());
  const [selectedFile, setSelectedFile] = useState<File>();
  const [entries, setEntries] = useState<Entry[]>([]);
  const next = activeEntry(entries, selectedFile);
  const { mode, erpCode, currency, rate, company, requester, overheadPct, profitPct } = next?.destination ?? draft;
  const inDollars = currency === 'USD';

  function editDestination(patch: Partial<Entry['destination']>) {
    if (!next) setDraft(previous => ({ ...previous, ...patch }));
    else setEntries(items => items.map(item => item.file === next.file
      ? { ...item, destination: { ...item.destination, ...patch } } : item));
  }

  function focusFile(file: File) {
    setSelectedFile(file);
    setMessage('');
    if (activity.file !== file) activity.reset();
    codeInputRef.current?.focus({ preventScroll: true });
    panel.current?.parentElement?.scrollTo(0, 0);
  }
  const activity = useQuoteActivity();
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [previewNames, setPreviewNames] = useState({ pdf: '', excel: '' });
  const [flow, setFlow] = useState<(Attempt & { required: RequiredQuoteOptions }) | null>(null);
  const [askComplete, setAskComplete] = useState(false);
  const completeChoice = useRef<LineChoice>('replace');
  const [working, setWorking] = useState(false);
  const [upload, setUpload] = useState<UploadPhase>();
  const running = working || !!upload;
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const failedStep = activity.rows.find(row => row.state === 'error');
  const help = useQuoteHelp(
    message ? 'parameters' : failedStep?.key ?? 'analyze',
    active ? message || failedStep?.error : undefined,
    message ? undefined : activity.file,
  );

  useQuoteAdvice(message || failedStep?.error, help?.text);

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
    if (upload) return;
    const current = queueRef.current?.querySelector<HTMLElement>(running ? '[data-state="reading"]' : '[data-state="error"]');
    const scrollOptions = { block: 'nearest', container: 'nearest' } as const;
    current?.scrollIntoView(scrollOptions);
  }, [entries, running, upload]);

  function warmPreview(file: File) {
    if (previews.includes(file)) return;
    const kind = isExcel(file.name) ? 'excel' : 'pdf';
    setPreviewNames(current => ({ ...current, [kind]: file.name }));
  }

  function removeFile(file: File) {
    if (activity.file === file) activity.reset();
    setEntries(items => items.filter(item => item.file !== file));
    if (file === selectedFile) setSelectedFile(undefined);
    setMessage('');
  }

  function selectFiles(files: File[], pdf?: boolean) {
    if (running) return;
    const selected = success ? [] : [...entries];
    const rejected = new Set<string>();
    for (const file of files) {
      const allowed = (pdf !== false && /\.pdf$/i.test(file.name)) || (pdf !== true && isExcel(file.name));
      if (!allowed || file.name.startsWith('~$')) {
        rejected.add(pdf == null ? 'Selecciona PDF o Excel.' : pdf ? 'Selecciona archivos PDF.' : 'Selecciona un libro de Excel.');
      } else if (selected.some(item => item.file.name.toLowerCase() === file.name.toLowerCase())) {
        rejected.add('Ya hay un archivo con ese nombre. Quítalo para sustituirlo.');
      } else {
        // El borrador manual solo se aplica al primer archivo. Los demás conservan su propio destino.
        selected.push(addEntry(file, selected.length ? emptyDestination(mode) : draft));
      }
    }
    if (selected.length) {
      if (success) activity.reset();
      setEntries(selected);
      if (!entries.length || success) {
        setSelectedFile(selected[0].file);
        setDraft(emptyDestination(mode));
      }
    }
    warn([...rejected].join(' '));
  }

  function update(file: File, state: Entry['state'], receipt?: string) {
    setEntries(prev => prev.map(item => item.file === file ? { ...item, state, receipt } : item));
  }

  function detail(err:unknown) {
    const text = err instanceof Error ? err.message.replace(/^.*?Error: /, '') : 'No se pudo consultar el ERP.';
    return isMissingConnector(text) ? 'El envío al ERP no está disponible. No se envió la cotización.' : text;
  }

  function destinationReady() {
    if (mode==='completar' && erpCode.trim() && !validErpCode(erpCode)) {
      warn('Revisa el código ERP.');
      codeInputRef.current?.focus({ preventScroll: true });
      return false;
    }
    if (inDollars && !validRate(rate)) {
      notify(rate.trim() ? 'El tipo de cambio debe estar entre 0,10 y 10, con hasta 10 decimales.' : 'Indica cuántos soles equivalen a un dólar.');
      rateInputRef.current?.focus();
      return false;
    }
    if (!validPercent(overheadPct) || !validPercent(profitPct)) {
      warn('Gastos generales y utilidad deben ser porcentajes entre 0 y 100.');
      return false;
    }
    return true;
  }

  function startPreparation() {
    notify('');
    if (!next || running || flow || askComplete) return;
    if (!destinationReady()) return;
    if (mode === 'completar') {
      setAskComplete(true);
      return;
    }
    completeChoice.current = 'replace';
    void prepare(next.file);
  }

  function chooseComplete(choice: LineChoice) {
    if (!next || (choice !== 'replace' && choice !== 'keep')) return;
    completeChoice.current = choice;
    setAskComplete(false);
    void prepare(next.file);
  }

  function applyErpRates(report: {
    overheadPct?: string | number | null; profitPct?: string | number | null;
    CostoIndirecto?: string | number | null; Utilidad?: string | number | null;
  } | null) {
    if (!report) return;
    const overheadRaw = report.overheadPct ?? report.CostoIndirecto;
    const profitRaw = report.profitPct ?? report.Utilidad;
    const overhead = overheadRaw == null || overheadRaw === '' ? '' : String(overheadRaw);
    const profit = profitRaw == null || profitRaw === '' ? '' : String(profitRaw);
    if (!overhead && !profit) return;
    editDestination({
      ...(overhead ? { overheadPct: overhead } : {}),
      ...(profit ? { profitPct: profit } : {}),
    });
  }

  const ratesCode = useRef('');
  useEffect(() => {
    if (mode !== 'completar' || !erpCode.trim() || !validErpCode(erpCode)) {
      ratesCode.current = '';
      return;
    }
    if (ratesCode.current === erpCode.trim()) return;
    const api = window.electronAPI?.quotes;
    if (!api?.lookup) return;
    const code = erpCode.trim();
    const timer = window.setTimeout(() => {
      void api.lookup(code).then(report => {
        if (!report) return;
        ratesCode.current = code;
        applyErpRates(report);
      }).catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [mode, erpCode]);

  async function prepare(file:File, settings = defaults, resolution?: QuoteResolution, keepFlow = false) {
    const api=window.electronAPI?.quotes;
    if (!api) return warn(desktopMessage);
    if (running || (!keepFlow && flow) || next?.file !== file) return;
    setSelectedFile(file);
    if (!destinationReady()) return;
    const options:QuoteOptions={
      ...settings,resolution,mode,erpCode:mode==='completar'?erpCode.trim():'', ruc:'',
      ...(mode === 'crear' && { company: company.trim() }),
      currency, rate: inDollars ? rate.trim().replace(',', '.') : '', roundRate: false,
      requester:requester.trim(), paymentCondition:'',
      overheadPct: overheadPct.trim(), profitPct: profitPct.trim(),
    };
    setMessage('');
    setWorking(true);
    activity.start(file);
    update(file,'reading');
    try {
      let data=await api.prepare(file,options);
      activity.setRepair(data.repair);
      if ('review' in data) {
        const choice = completeChoice.current === 'keep' ? 'keep' : 'replace';
        resolution = {
          key: data.review.key,
          choices: data.review.conflicts.map(() => choice),
        };
        options.resolution = resolution;
        activity.advance('erp', 'active', choice === 'keep' ? 'Completando partidas faltantes' : 'Reemplazando partidas');
        data = await api.prepare(file, options);
        activity.setRepair(data.repair);
      }
      if ('local' in data) {
        activity.setLocal(data.local);
        activity.advance('erp', 'unavailable', 'Falta el conector del ERP');
        update(file, 'local');
        return;
      }
      if ('blocked' in data) {
        activity.advance('erp', 'active');
        throw new Error(data.blocked);
      }
      if ('required' in data) {
        if (data.required.needsRate) {
          throw new Error('Revisa la moneda del archivo e indica el tipo de cambio en Dólares.');
        }
        activity.advance('structure', 'paused', 'Completar datos de la cotización');
        update(file,'pending');
        setFlow({ file, settings: { ...settings, rate: options.rate }, resolution, required: data.required });
        return;
      }
      if ('review' in data) {
        throw new Error('No se pudieron aplicar las partidas pendientes.');
      }
      if (inDollars && (Number(data.conversionRate) !== Number(options.rate)
          || (data.previous < data.count && data.conversion?.lines.length !== data.count - data.previous))) {
        throw new Error('No se pudo confirmar la conversión a soles. Revisa el tipo de cambio y vuelve a subir la cotización.');
      }
      if (mode === 'completar' && data.erpRates?.length >= 2) {
        applyErpRates({ overheadPct: data.erpRates[0], profitPct: data.erpRates[1] });
      }
      if (data.previous === data.count) {
        activity.advance('erp', 'skipped', 'Cotización ya registrada');
        update(file, data.kept ? 'kept' : 'done', data.code);
        setDraft(emptyDestination(mode));
        setWorking(false);
        return;
      }
      activity.advance('erp', 'done');
      setUpload('sending');
      setWorking(false);
      await uploadQuote(file, data);
      return;
    } catch(err) {
      const reason = detail(err);
      activity.fail(reason);
      notify(reason);
      update(file,'error');
      setFlow(null);
      setUpload(undefined);
    } finally {setWorking(false);}
  }

  async function uploadQuote(file: File, data: QuotePreview) {
    const api=window.electronAPI?.quotes;
    if(!api) return warn(desktopMessage);
    const same = data.erpRates.every((value, index) => value === data.fileRates[index]);
    const rates: Rates = same || completeChoice.current === 'keep' ? 'erp' : 'file';
    activity.advance('send');
    setUpload('sending');
    setWorking(true);
    update(file,'reading');
    try{
      const receipt=await api.send(data.token,rates);
      if(!receipt.code) throw new Error('No se pudo subir la cotización al ERP.');
      setUpload('verified');
      activity.advance('send', 'done');
      update(file,'done',receipt.code);
      setRevision(v=>v+1);
      setDraft(emptyDestination(mode));
    } catch(err){
      const reason = detail(err);
      activity.fail(reason);
      notify(reason);
      update(file,'error');
      setUpload(undefined);
    } finally {
      setWorking(false);
    }
  }

  const retrying = next?.state === 'error' || next?.state === 'local';
  useEffect(()=>{
    if (!active) setPreviewFile(null);
    if(!active && !working) {
      setUpload(undefined);
      setFlow(null);
      setAskComplete(false);
    }
  },[active,working]);

  useEffect(() => {
    if (mode !== 'completar') setAskComplete(false);
  }, [mode]);

  if (!active) return null;
  return (
    <div ref={panel} className="qt" onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
      <div className="qt-header">
        <h1><img src={uploadIcon} alt="" draggable={false} />Subir Cotización</h1>
        <input hidden type="file" ref={picker} multiple accept={['.pdf', ...excelExtensions].join(',')}
          onChange={event => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            if (files.length) selectFiles(files);
          }} />
        <button type="button" className="qt-folder qt-explore" disabled={running}
          title="Seleccionar archivos de Excel o PDF" onClick={() => picker.current?.click()}>
          Explorar archivos
        </button>
      </div>

      <fieldset
        className="qt-panel qt-erp-bar"
        aria-label="Datos de destino ERP"
      >
        <legend className="qt-mode-switch" aria-label="Modo de carga ERP">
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
                onClick={() => editDestination({ mode: item.id })}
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
        </legend>

        {count > 1 && next && <label className="qt-destination-file">
          Destino para
          <select value={next.file.name} disabled={running} onChange={event => {
            const entry = entries.find(item => item.file.name === event.target.value);
            if (entry) focusFile(entry.file);
          }}>
            {entries.filter(item => item.state !== 'done' && item.state !== 'kept').map(item =>
              <option key={item.file.name} value={item.file.name}>{item.file.name}</option>)}
          </select>
        </label>}
        <div className="qt-erp-fields" data-mode={mode}>
          <div className="qt-destination">
            <label className="qt-subbox qt-subbox-code">
              <span className="qt-subbox-title">
                {mode==='completar'?'Código':'Nombre de la empresa'} <span className="qt-req-tag">{mode==='completar'?'Destino ERP':'Cliente'}</span>
              </span>
              <input
                ref={codeInputRef}
                type="text"
                disabled={running}
                maxLength={mode==='completar'?18:150}
                placeholder={mode==='completar'?'000000':'Razón social'}
                value={mode==='completar'?erpCode:company}
                onChange={e => editDestination(mode === 'completar'
                  ? { erpCode: e.target.value.toUpperCase() } : { company: e.target.value })}
              />
            </label>
            {mode === 'crear' && (
              <label className="qt-subbox">
                <span className="qt-subbox-title">Solicitante</span>
                <input
                  type="text"
                  disabled={running}
                  placeholder="Opcional"
                  value={requester}
                  onChange={e => editDestination({ requester: e.target.value.toLocaleUpperCase('es-PE') })}
                />
              </label>
            )}
          </div>
          <div className="qt-subbox qt-currency" role="group" aria-label="Tipo Moneda">
            <span className="qt-subbox-title">Tipo Moneda</span>
            <div className="qt-currency-options">
              {(['PEN', 'USD'] as const).map(value => (
                <button type="button" key={value} disabled={running} aria-pressed={currency === value}
                  onClick={() => editDestination({ currency: value })}>
                  {value === 'PEN' ? 'Soles' : 'Dólares'}
                </button>
              ))}
            </div>
          </div>
          <div className="qt-rate-slot" aria-hidden={!inDollars}>
            <label className="qt-subbox qt-exchange">
              <span className="qt-subbox-title">Tipo de cambio</span>
              <input ref={rateInputRef} type="text" inputMode="decimal" autoComplete="off"
                placeholder="Ej. 3,75" required={inDollars} disabled={running || !inDollars}
                value={rate} aria-invalid={inDollars && !!rate && !validRate(rate)}
                onChange={e => editDestination({ rate: e.target.value })} />
            </label>
          </div>
          <label className="qt-subbox qt-subbox-pct">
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
                onChange={e => editDestination({ overheadPct: e.target.value })}
              />
              <span>%</span>
            </div>
          </label>

          <label className="qt-subbox qt-subbox-pct">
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
                onChange={e => editDestination({ profitPct: e.target.value })}
              />
              <span>%</span>
            </div>
          </label>
        </div>
      </fieldset>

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
              <li key={file.name} data-state={state} data-selected={count > 1 && file === next?.file}>
                <button type="button" className="qt-preview-trigger" disabled={running}
                  aria-label={`Previsualizar ${file.name}`}
                  onPointerEnter={() => warmPreview(file)} onFocus={() => warmPreview(file)}
                  onClick={() => { warmPreview(file); setPreviewFile(file); }}>
                  <FileArt small pdf={/\.pdf$/i.test(file.name)} />
                  <span className="qt-file-info" title={file.name}>{file.name}</span>
                  <span className="qt-size">{fileSize(file.size)}</span>
                </button>
                {state === 'reading' && (
                  <span className="qt-reading"><LoaderCircle className="qt-spin" size={17} aria-label="Leyendo" /></span>
                )}
                {receipt && <b className="qt-erp-code">{receipt}</b>}
                {state === 'done' && <Check size={18} color="var(--app-accent, var(--qt-blue))" aria-label="Registrada en el ERP" />}
                {state === 'kept' && <span className="qt-size">Sin cambios</span>}
                {state === 'local' && <span className="qt-size" title="Validado localmente, sin enviar al ERP">Validado</span>}
                {(state === 'pending' || state === 'error' || state === 'local') && count > 1 && <button className="qt-icon" disabled={running}
                  aria-label={file === next?.file ? 'Subir cotización' : 'Editar destino de ' + file.name}
                  title={file === next?.file ? 'Subir cotización' : 'Editar destino'}
                  onClick={() => file === next?.file ? startPreparation() : focusFile(file)}>
                  {file === next?.file ? <CloudUpload size={18}/> : <SquarePen size={18}/>}</button>}
                {(count > 1 || state !== 'reading') && <button className="qt-icon qt-remove" disabled={running} aria-label={`Quitar ${file.name}`}
                  onClick={() => removeFile(file)}>
                  <X size={18} strokeWidth={3} />
                </button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="qt-state" aria-label="Carga de cotizaciones">
        {upload
          ? <QuoteUpload phase={upload}
              onFinish={() => setUpload(undefined)} />
          : <QuoteProgress value={progress} />}
        <QuoteActivity rows={activity.rows} file={activity.file} />
        {activity.repair && <RepairSummary repair={activity.repair} />}
        {activity.local && !activity.repair && <LocalSummary review={activity.local} />}
        <div className="qt-state-actions" inert={!!upload}>
          {success ? <button className="qt-primary" onClick={() => {
            activity.reset(); setEntries([]); setSelectedFile(undefined); setMessage('');
          }}>
            Nueva carga <Plus size={17}/></button> :
            <button className="qt-primary" disabled={!next || running} onClick={startPreparation}>
              {running ? 'Subiendo…' : 'Subir cotización'}
              {!running && retrying && <RotateCw size={17}/>}
            </button>}
        </div>
      </section>
      <QuoteHistory revision={revision} disabled={running} select={code=>{
        editDestination({mode: 'completar', erpCode: code.replace(/^CS-001-/, '')});
        setMessage(''); codeInputRef.current?.focus();
        panel.current?.parentElement?.scrollTo(0,0);
      }}/>
      {previews.map(file => file && (
        <QuoteFilePreview key={file.name} file={file} open={previewFile === file} close={() => setPreviewFile(null)} />
      ))}
      {askComplete && <QuoteCompleteDialog
        close={() => setAskComplete(false)}
        choose={chooseComplete}
      />}
      {flow && <QuoteFlowDialog
        settings={flow.settings}
        required={flow.required}
        busy={working}
        close={() => { if (!working) setFlow(null); }}
        saveSettings={nextOptions => {
          void prepare(flow.file, nextOptions, flow.resolution, true);
        }}
      />}
    </div>
  );
}
