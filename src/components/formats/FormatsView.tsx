import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, Check, CircleAlert, Download, Eye,
  FileText, FolderOpen, LoaderCircle, ScanSearch, UploadCloud, X,
} from 'lucide-react';
import { findPartner, gloria, isGloria, normalize, type Partner } from '../../data/partners';
import type { Fields, FormatSource, Layout, ExportResult, OutputKind } from '../../formats';
import pdfIcon from '../../assets/pdf.svg';
import { CompanyCarousel } from './CompanyCarousel';
import { FormatPreview } from './FormatPreview';
import './formats.css';

const labels: Record<keyof Fields, string> = {
  cotizacion: 'N.º de cotización', fecha: 'Fecha', cliente: 'Razón social', ruc: 'RUC del cliente',
  direccion: 'Dirección', solicitante: 'Atención', descripcion: 'Asunto', alcance: 'Alcance',
  incluye: 'Arco Iris proporcionará', aporta: 'El cliente proporcionará', consideraciones: 'Exclusiones',
  pago: 'Forma de pago', validez: 'Validez de la oferta', inicio: 'Inicio de obra', entrega: 'Tiempo de ejecución',
};
const sections: { title: string; keys: (keyof Fields)[] }[] = [
  { title: 'Datos', keys: ['cotizacion', 'fecha', 'cliente', 'ruc', 'direccion', 'solicitante', 'descripcion'] },
  { title: 'Alcance', keys: ['alcance', 'incluye', 'aporta', 'consideraciones'] },
  { title: 'Condiciones', keys: ['pago', 'validez', 'inicio', 'entrega'] },
];

function getError(e: unknown) {
  return e instanceof Error ? e.message.replace(/^.*?Error: /, '') : 'No se pudo completar la operación.';
}

function directoryFields(partner: Partner) {
  return { cliente: partner.name, ruc: partner.ruc, direccion: partner.address || '' };
}

export function FormatsView({ active }: { active: boolean }) {
  const [data, setData] = useState<FormatSource>();
  const [base, setBase] = useState<Fields>();
  const [terms, setTerms] = useState<FormatSource['textos']>();
  const [section, setSection] = useState(0);
  const [busy, setBusy] = useState<'read' | 'write'>();
  const [error, setError] = useState('');
  const [result, setResult] = useState<ExportResult>();
  const [drag, setDrag] = useState(false);
  const [partner, setPartner] = useState<Partner>();
  const root = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const api = window.electronAPI?.formats;

  const autoGloria = Boolean(data?.es_gloria_erp || isGloria(data?.fields.cliente || ''));
  const layout: Layout = partner === gloria || (!partner && autoGloria) ? 'gloria' : 'comercial';
  const isGloriaMode = layout === 'gloria';
  const original = isGloriaMode;
  const client = (original ? data?.fields : base)?.cliente || '';
  const selected = partner ?? (isGloriaMode || isGloria(client) ? gloria : findPartner(client));
  const isKallpa = !original && (selected?.slug === 'kallpa' || base?.ruc === '20538810682' || /\bKALLPA\b/i.test(client));
  const template = isKallpa ? 'kallpa' : 'comercial';
  const fields = base && { ...base, ...terms?.[template] };
  const shown = original ? data?.fields : fields;
  const differs = !!data && !original && normalize(fields?.cliente || '') !== normalize(data.fields.cliente);

  useEffect(() => {
    if (active) root.current?.parentElement?.scrollTo(0, 0);
  }, [active]);
  useEffect(() => () => { void api?.clear(); }, [api]);

  function resetResult() { setResult(undefined); setError(''); }
  function restoreCustomer() {
    if (data && partner && partner !== gloria && base) {
      const { cliente, solicitante } = data.fields;
      const saved = findPartner(cliente);
      setBase({ ...base, cliente, solicitante, ruc: data.fields.ruc || saved?.ruc || '', direccion: data.fields.direccion || saved?.address || '' });
    }
    setPartner(undefined);
  }
  function selectPartner(p: Partner) {
    if (p === gloria) {
      restoreCustomer();
      setPartner(gloria);
    } else {
      if (base) {
        setBase({
          ...base,
          ...directoryFields(p),
          solicitante: data && normalize(p.name) === normalize(data.fields.cliente) ? data.fields.solicitante : '',
        });
      }
      setPartner(p);
    }
    setSection(0);
    resetResult();
  }
  function toggleCompany(p: Partner) {
    if (p !== partner) return selectPartner(p);
    restoreCustomer();
    resetResult();
  }
  async function read(file?: File) {
    if (!file || busy) return;
    if (!api) return setError('Abre la aplicación de escritorio para leer el PDF.');
    if (!/\.pdf$/i.test(file.name)) return setError('Solo se admite un archivo PDF del ERP.');
    setBusy('read');
    resetResult();
    try {
      const parsed = await api.read(file);
      const f = parsed.fields;
      const match = findPartner(f.cliente);
      const next = { ...f, ruc: f.ruc || match?.ruc || '', direccion: f.direccion || match?.address || '' };
      if (partner && partner !== gloria) {
        if (normalize(partner.name) !== normalize(f.cliente)) {
          Object.assign(next, directoryFields(partner), { solicitante: '' });
        }
      } else if (parsed.es_gloria_erp || isGloria(f.cliente)) {
        setPartner(gloria);
      }
      setData(parsed);
      setTerms(parsed.textos);
      setBase(next);
      setSection(0);
    } catch (e) { setError(getError(e)); }
    finally { setBusy(undefined); }
  }
  async function generate() {
    if (!data || !fields || !api || busy) return;
    if (differs && !window.confirm('La empresa elegida es distinta de la del PDF. ¿Generar la propuesta para ' + fields.cliente + ' con las partidas del archivo original?')) return;
    setBusy('write');
    setError('');
    try {
      const saved = await api.exportPair({ id: data.id, fields, layout });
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
              <h2>{isGloriaMode ? 'PDF del ERP · Gloria S.A.' : isKallpa ? 'Cotización · Kallpa' : 'PDF de cotización'}</h2>
              {data && (
                <button
                  type="button"
                  className="fm-link"
                  disabled={!!busy}
                  onClick={() => {
                    setData(undefined);
                    setTerms(undefined);
                    setBase(undefined);
                    setPartner(undefined);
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
                if (e.dataTransfer.files.length !== 1) return setError('Suelta un solo PDF del ERP.');
                void read(e.dataTransfer.files[0]);
              }}
            >
              <input
                type="file"
                accept=".pdf"
                aria-label="Cargar PDF del ERP"
                disabled={!!busy}
                onChange={e => { void read(e.target.files?.[0]); e.target.value = ''; }}
              />
              {busy === 'read' ? <LoaderCircle className="animate-spin" /> : <img src={pdfIcon} alt="" />}
              <strong>
                {busy === 'read'
                  ? 'Analizando estructura y OCR…'
                  : drag
                    ? 'Suelta el PDF aquí'
                    : data?.name || (isGloriaMode ? 'Arrastra el PDF del ERP de Gloria o selecciónalo' : 'Arrastra tu PDF o selecciona un archivo')}
              </strong>
              {data ? (
                <span>{data.codigo} · {data.partidas.length} partidas</span>
              ) : (
                <span><UploadCloud size={15} /> Detección vectorial + OCR avanzado · Hasta 60 MB</span>
              )}
            </label>
            {data && (
              <div className="fm-summary">
                <span>{isGloriaMode && data.totales.total_con_igv ? 'Valor Total de la Oferta (inc. IGV)' : 'Valor de la oferta'}</span>
                <b>
                  {isGloriaMode ? 'S/' : data.moneda}{' '}
                  {Number(isGloriaMode && data.totales.total_con_igv ? data.totales.total_con_igv : data.totales.total).toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                  })}
                </b>
              </div>
            )}
            {isGloriaMode && data?.letras && (
              <div className="fm-gloria-son-pill">{data.letras}</div>
            )}
            {data?.avisos.map(msg => <p className="fm-warn" key={msg}><CircleAlert size={16} />{msg}</p>)}
            {differs && <p className="fm-warn">El cliente original es {data?.fields.cliente}. Revisa el destinatario.</p>}
          </section>

          {data && fields && !original && (
            <fieldset className="fm-card" disabled={!!busy}>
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
                        const saved = findPartner(value);
                        setBase({ ...fields, cliente: value, ruc: saved?.ruc || '', direccion: saved?.address || '' });
                        setPartner(undefined);
                      } else if (terms && key in terms[template]) {
                        setTerms({ ...terms, [template]: { ...terms[template], [key]: value } });
                      } else setBase({ ...fields, [key]: value });
                      resetResult();
                    },
                  };
                  return (
                    <label key={key} className={section === 1 || ['direccion', 'descripcion', 'cliente', 'ruc'].includes(key) ? 'wide' : ''}>
                      {isKallpa && key === 'incluye' ? 'Arco Iris Maquiservicios EIRL proporcionará' : labels[key]}
                      {section === 1 || key === 'descripcion' ? (
                        <textarea {...props} className={isKallpa && section === 1 ? 'fm-terms' : undefined} rows={2} />
                      ) : (
                        <input {...props} inputMode={key === 'ruc' ? 'numeric' : 'text'} maxLength={key === 'ruc' ? 11 : 500} />
                      )}
                    </label>
                  );
                })}
              </div>
              <p className="fm-note">
                {isKallpa
                  ? section === 1
                    ? 'Textos del modelo Kallpa. Puedes editar cada punto o agregar uno por línea.'
                    : 'Se conservan los datos del PDF y se completan los textos faltantes con el modelo Kallpa. Revisa las condiciones antes de generar.'
                  : section === 1
                  ? 'Escribe un punto por línea. Si dejas el alcance vacío, se usará el asunto.'
                  : 'Los campos sin datos se indican con un guion. La firma queda pendiente.'}
              </p>
            </fieldset>
          )}

          {isGloriaMode && (
            <section className="fm-card fm-info fm-gloria-engine-card">
              <div className="fm-engine-badge">
                <ScanSearch size={16} />
                <span>Motor exclusivo Gloria S.A. · OCR + Geometría</span>
              </div>
              <h2>{data ? data.fields.cliente : 'Procesamiento directo ERP Gloria'}</h2>
              <p>
                Conserva intacto el modelo del ERP aplicando automáticamente el nuevo logotipo en cada hoja, la firma del Gerente General en grande, simbología en soles y el contenedor oscuro final.
              </p>
              <div><Check size={17} /><b>Logos por hoja</b><span>Reemplazo superior izquierdo</span></div>
              <div><Check size={17} /><b>Firma Gerente</b><span>Recuadro Datos del Proveedor</span></div>
              <div><Check size={17} /><b>Cierre S/ + SON</b><span>Simbología S/ y barra oscura</span></div>
            </section>
          )}

          {!isGloriaMode && (!data || original) && (
            <section className="fm-card fm-info">
              <h2>{data ? data.fields.cliente : 'Archivos de salida'}</h2>
              {data && <p>{data.fields.descripcion}</p>}
              <div><FileText size={19} /><b>PDF</b><span>{original ? 'Copia del original' : 'Modelo COM-FR-001'}</span></div>
              <div><FileText size={19} /><b>Word</b><span>Tablas editables</span></div>
            </section>
          )}
        </div>

        <section className="fm-card fm-preview">
          <div className="fm-row">
            <h2>{isGloriaMode ? 'Vista previa · Gloria' : isKallpa ? 'Vista previa · Kallpa' : data ? 'Vista previa' : 'Modelo de salida'}</h2>
            <button type="button" className="fm-link" onClick={() => viewer.current?.showModal()}>
              <Eye size={16} /> {isKallpa && data ? 'Ver propuesta' : data ? 'Ver partidas' : 'Ampliar'}
            </button>
          </div>
          <FormatPreview data={data} fields={shown} layout={layout} kallpa={isKallpa} />
          {isKallpa && <p className="fm-note">COM-FR-001 · Logo en cada página y firma del gerente general al final.</p>}
          <button type="button" className="fm-primary" disabled={!data || !!busy} onClick={generate}>
            {busy === 'write' ? <LoaderCircle className="animate-spin" size={18} /> : <Download size={18} />}
            {busy === 'write'
              ? 'Procesando documentos…'
              : isGloriaMode
                ? 'Procesar Formato Gloria (PDF y Word)'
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
        <FormatPreview data={data} fields={shown} layout={layout} kallpa={isKallpa} full />
      </dialog>
    </div>
  );
}
