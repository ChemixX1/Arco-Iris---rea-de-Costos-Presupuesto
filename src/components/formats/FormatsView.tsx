import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, Check, CircleAlert, Download, Eye, FileText,
  FolderOpen, LoaderCircle, Sparkles, UploadCloud, X,
} from 'lucide-react';
import { normalize, type Partner } from '../../data/partners';
import { findFormatPartner } from '../../data/formatPartners';
import { termNames, type Fields, type FormatSource, type ExportResult, type OutputKind } from '../../formats';
import pdfIcon from '../../assets/pdf.svg';
import { CompanyCarousel } from './CompanyCarousel';
import { FormatPreview } from './FormatPreview';
import './formats.css';

const labels: Record<keyof Fields, string> = {
  cotizacion: 'N.º de cotización', fecha: 'Fecha', cliente: 'Razón social', ruc: 'RUC del cliente',
  direccion: 'Dirección', solicitante: 'Atención', descripcion: 'Asunto', alcance: 'Alcance de la obra',
  incluye: 'Arco Iris Maquiservicios EIRL proporcionará', aporta: 'El cliente proporcionará', consideraciones: 'Exclusiones',
  pago: 'Forma de pago', validez: 'Validez de la oferta', inicio: 'Inicio de obra', entrega: 'Tiempo de ejecución',
  cierre: 'Despedida y firma',
};
const sections: { title: string; keys: (keyof Fields)[] }[] = [
  { title: 'Datos', keys: ['cotizacion', 'fecha', 'cliente', 'ruc', 'direccion', 'solicitante', 'descripcion'] },
  { title: 'Alcance', keys: ['alcance', 'incluye', 'aporta', 'consideraciones'] },
  { title: 'Condiciones', keys: ['pago', 'validez', 'inicio', 'entrega', 'cierre'] },
];

function getError(e: unknown) {
  return e instanceof Error ? e.message.replace(/^.*?Error: /, '') : 'No se pudo completar la operación.';
}

function customer(original: Fields, choice?: Partner) {
  const match = findFormatPartner(original.cliente, original.ruc);
  if (choice && choice !== match)
    return { cliente: choice.name, ruc: choice.ruc, direccion: choice.address || '', solicitante: '' };
  return {
    cliente: original.cliente, solicitante: original.solicitante,
    ruc: original.ruc || match?.ruc || '', direccion: original.direccion || match?.address || '',
  };
}

export function FormatsView({ active }: { active: boolean }) {
  const [data, setData] = useState<FormatSource>();
  const [fields, setFields] = useState<Fields>();
  const [section, setSection] = useState(0);
  const [busy, setBusy] = useState<'read' | 'write'>();
  const [assistant, setAssistant] = useState<'pending' | 'gemini' | 'local'>();
  const [error, setError] = useState('');
  const [result, setResult] = useState<ExportResult>();
  const [drag, setDrag] = useState(false);
  const [pendingCustomer, setPendingCustomer] = useState<Partner>();
  const request = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const api = window.electronAPI?.formats;
  const selected = fields ? findFormatPartner(fields.cliente, fields.ruc) : pendingCustomer;
  const differs = !!data && !!fields && (normalize(fields.cliente) !== normalize(data.fields.cliente)
    || (!!data.fields.ruc && fields.ruc !== data.fields.ruc));
  const edited = !!data && !!fields && termNames.some(key => fields[key] !== data.plantilla[key]);

  useEffect(() => {
    if (active) root.current?.parentElement?.scrollTo(0, 0);
  }, [active]);
  useEffect(() => () => { request.current++; void api?.clear(); }, [api]);

  function resetResult() { setResult(undefined); setError(''); }

  function toggleCompany(p: Partner) {
    const next = p === selected ? undefined : p;
    if (data && fields) setFields({ ...fields, ...customer(data.fields, next) });
    else setPendingCustomer(next);
    setSection(0);
    resetResult();
  }

  async function complete(parsed: FormatSource) {
    if (!api?.complete) return setAssistant('local');
    const token = ++request.current;
    setAssistant('pending');
    try {
      const reply = await api.complete(parsed.id);
      if (token !== request.current) return;
      // La espera nunca bloquea la edición y ninguna respuesta pisa cambios del usuario.
      setFields(current => {
        if (!current) return current;
        const next = { ...current };
        for (const key of termNames) {
          if (current[key] === parsed.plantilla[key]) next[key] = reply.fields[key];
        }
        return next;
      });
      setAssistant(reply.source);
    } catch {
      if (token === request.current) setAssistant('local');
    }
  }

  function resetTerms() {
    if (!data || !fields) return;
    if (edited && !window.confirm('¿Restaurar los aportes, exclusiones, condiciones y despedida del modelo? Se conservarán los datos de la obra y las partidas.')) return;
    setFields({ ...fields, ...data.plantilla });
    resetResult();
    void complete(data);
  }

  async function read(file?: File) {
    if (!file || busy) return;
    if (!api) return setError('Abre la aplicación de escritorio para leer el PDF.');
    if (!/\.pdf$/i.test(file.name)) return setError('Solo se admite un archivo PDF.');
    setBusy('read');
    resetResult();
    try {
      const parsed = await api.read(file);
      setData(parsed);
      setFields({ ...parsed.fields, ...customer(parsed.fields, pendingCustomer) });
      setPendingCustomer(undefined);
      setSection(0);
      void complete(parsed);
    } catch (e) { setError(getError(e)); }
    finally { setBusy(undefined); }
  }

  async function generate() {
    if (!data || !fields || !api || busy) return;
    if (differs && !window.confirm('El destinatario cambió. ¿Generar la propuesta para ' + fields.cliente + ' con las partidas del archivo original?')) return;
    const issues = data.incidencias || [];
    const conservarImportes = issues.length > 0;
    if (conservarImportes && !window.confirm(issues.join('\n') +
      '\n\n¿Generar los documentos conservando las cantidades, precios y parciales del PDF original?')) return;
    setBusy('write');
    setError('');
    try {
      const saved = await api.exportPair({ id: data.id, fields, conservarImportes });
      if (saved) setResult(saved);
    } catch (e) { setError(getError(e)); }
    finally { setBusy(undefined); }
  }
  function open(kind: OutputKind) {
    api?.open(kind).catch(e => setError(getError(e)));
  }
  if (!active) return null;
  return (
    <div className="fm" ref={root} onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
      <div className="fm-head">
        <h1>Formato</h1>
      </div>

      <CompanyCarousel selected={selected} disabled={!!busy} onSelect={toggleCompany} />

      <div className="fm-grid">
        <div className="fm-stack">
          <section className="fm-card">
            <div className="fm-row">
              <h2>PDF de cotización</h2>
              {data && (
                <button
                  type="button"
                  className="fm-link"
                  disabled={!!busy}
                  onClick={() => {
                    setData(undefined);
                    request.current++;
                    setAssistant(undefined);
                    setFields(undefined);
                    setPendingCustomer(undefined);
                    resetResult();
                    void api?.clear();
                  }}
                >
                  <X size={14} /> Quitar
                </button>
              )}
            </div>
            <label
              className={'fm-drop' + (drag ? ' over' : '') + (data ? ' loaded' : '')}
              onDragOver={e => { e.preventDefault(); if (!busy) setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => {
                e.preventDefault();
                setDrag(false);
                if (e.dataTransfer.files.length !== 1) return setError('Suelta un solo PDF.');
                void read(e.dataTransfer.files[0]);
              }}
            >
              <input
                type="file"
                accept=".pdf"
                aria-label="Cargar PDF de cotización"
                disabled={!!busy}
                onChange={e => { void read(e.target.files?.[0]); e.target.value = ''; }}
              />
              {busy === 'read' ? <LoaderCircle className="animate-spin" /> : <img src={pdfIcon} alt="" />}
              <strong>
                {busy === 'read'
                  ? 'Leyendo partidas e importes…'
                  : drag
                    ? 'Suelta el PDF aquí'
                    : data?.name || 'Arrastra tu PDF o selecciona un archivo'}
              </strong>
              {data ? (
                <span>{data.codigo} · {data.partidas.length} partidas</span>
              ) : (
                <span><UploadCloud size={15} /> ERP o cotización con texto seleccionable · Hasta 60 MB</span>
              )}
            </label>
            {data && (
              <div className="fm-summary">
                <span>{data.totales.total_con_igv ? 'Valor Total de la Oferta (inc. IGV)' : 'Valor de la oferta'}</span>
                <b>
                  {data.moneda === 'SOLES' ? 'S/' : data.moneda}{' '}
                  {Number(data.totales.total_con_igv ? data.totales.total_con_igv : data.totales.total).toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                  })}
                </b>
              </div>
            )}
            {data?.incidencias?.map(msg => <p className="fm-warn" key={msg}><CircleAlert size={16} />{msg}</p>)}
            {data?.avisos.map(msg => <p className="fm-warn" key={msg}><CircleAlert size={16} />{msg}</p>)}
            {differs && <p className="fm-warn">El cliente original es {data?.fields.cliente}. Revisa el destinatario.
              <button className="fm-link" type="button" disabled={!!busy} onClick={() => {
                if (data && fields) setFields({ ...fields, ...customer(data.fields) });
                resetResult();
              }}>Restaurar</button></p>}
          </section>

          {data && fields && (
            <fieldset className="fm-card" disabled={!!busy}>
              <div className="fm-gemini">
                {assistant === 'pending' ? <LoaderCircle className="animate-spin" size={19} /> : <Sparkles size={19} />}
                <div role="status">
                  <b>{assistant === 'pending' ? 'Gemini está completando los textos…'
                    : assistant === 'gemini' ? 'Textos verificados con Gemini' : 'Textos del modelo local'}</b>
                  <p>{assistant === 'local' ? 'Gemini no pudo completar la consulta. Puedes editar y generar los archivos.'
                    : 'Las condiciones son comunes a todas las obras. Solo se envían los textos del modelo.'}</p>
                </div>
                {assistant !== 'pending' && (edited || assistant === 'local') && (
                  <button type="button" className="fm-link" onClick={resetTerms}>
                    {edited ? 'Restaurar textos' : 'Reintentar con Gemini'}
                  </button>
                )}
              </div>
              <div className="fm-tabs">
                {sections.map((s, i) => (
                  <button type="button" key={s.title} aria-pressed={section === i} onClick={() => setSection(i)}>
                    {s.title}
                  </button>
                ))}
              </div>
              <div className="fm-fields">
                {sections[section].keys.map(key => {
                  const props = {
                    value: fields[key],
                    maxLength: 8000,
                    placeholder: key === 'alcance' ? fields.descripcion : 'Completar',
                    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                      const value = e.target.value;
                      if (key === 'cliente') {
                        const saved = findFormatPartner(value);
                        setFields({ ...fields, cliente: value, ruc: saved?.ruc || '', direccion: saved?.address || '', solicitante: '' });
                      } else setFields({ ...fields, [key]: value });
                      resetResult();
                    },
                  };
                  return (
                    <label key={key} className={section !== 0 || ['direccion', 'descripcion', 'cliente', 'ruc'].includes(key) ? 'wide' : ''}>
                      {labels[key]}
                      {section !== 0 || key === 'descripcion' ? (
                        <textarea {...props} className="fm-terms" rows={2} />
                      ) : (
                        <input {...props} inputMode={key === 'ruc' ? 'numeric' : 'text'} maxLength={key === 'ruc' ? 11 : 500} />
                      )}
                    </label>
                  );
                })}
              </div>
              <p className="fm-note">
                {section === 1 ? 'Escribe una viñeta por línea. Si dejas el alcance vacío, se usará el asunto.'
                  : section === 2 ? 'Revisa los plazos y la forma de pago. La última línea de la despedida se centra sobre la firma.'
                  : 'Revisa los datos del destinatario. Cambiar de empresa conserva las partidas y las condiciones.'}
              </p>
            </fieldset>
          )}

          {!data && (
            <section className="fm-card fm-info">
              <h2>Modelo comercial · COM-FR-001</h2>
              <p>Todas las empresas utilizan el diseño de Kallpa. Gemini completa los aportes, las exclusiones, las condiciones comerciales y el cierre al cargar el PDF.</p>
              <div><FileText size={19} /><b>PDF</b><span>Logo y firma del gerente</span></div>
              <div><FileText size={19} /><b>Word</b><span>Tablas editables</span></div>
            </section>
          )}
        </div>

        <section className="fm-card fm-preview">
          <div className="fm-row">
            <h2>{data ? 'Vista previa' : 'Modelo de salida'}</h2>
            <button type="button" className="fm-link" onClick={() => viewer.current?.showModal()}>
              <Eye size={16} /> {data ? 'Ver propuesta' : 'Ampliar'}
            </button>
          </div>
          <FormatPreview data={data} fields={fields} />
          <p className="fm-note">COM-FR-001 · Logo en cada página y firma del gerente general al final.</p>
          <button type="button" className="fm-primary" disabled={!data || !!busy} onClick={generate}>
            {busy === 'write' ? <LoaderCircle className="animate-spin" size={18} /> : <Download size={18} />}
            {busy === 'write'
              ? 'Procesando documentos…'
              : 'Generar PDF y Word'}
          </button>
          {error && <p role="alert" className="fm-warn"><CircleAlert size={16} />{error}</p>}
          {result && (
            <div className="fm-saved" role="status">
              <p><Check size={16} /> Documentos guardados</p>
              <div>
                <button type="button" onClick={() => open('pdf')}>PDF <ArrowUpRight size={14} /></button>
                <button type="button" onClick={() => open('docx')}>Word <ArrowUpRight size={14} /></button>
                <button type="button" title={result.folder} onClick={() => open('folder')}><FolderOpen size={15} /> Carpeta</button>
              </div>
            </div>
          )}
        </section>
      </div>

      <dialog className="fm-dialog fm-large light-scroll" ref={viewer} aria-label="Revisión de la propuesta">
        <div className="fm-row">
          <h2>{data ? data.codigo : 'Modelo de salida'}</h2>
          <button type="button" aria-label="Cerrar vista previa" onClick={() => viewer.current?.close()}><X size={20} /></button>
        </div>
        <p>Vista de contenido. La distribución por páginas se ajusta al generar los documentos.</p>
        <FormatPreview data={data} fields={fields} full />
      </dialog>
    </div>
  );
}
