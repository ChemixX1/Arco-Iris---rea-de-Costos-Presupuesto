import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, BookOpen, Building2, Check, ChevronRight, CircleAlert, Download, Eye,
  FileText, FolderOpen, LoaderCircle, Search, Sparkles, UploadCloud, X,
} from 'lucide-react';
import { findPartner, isGloria, kallpa, normalize, partners, type Partner } from '../../data/partners';
import type { Fields, FormatSource, Layout, ExportResult, OutputKind } from '../../formats';
import pdfIcon from '../../assets/pdf.svg';
import { FormatPreview } from './FormatPreview';
import './formats.css';

const profiles = [
  { name: 'Automático', icon: '', color: '#212235' },
  { name: 'Gloria', icon: 'G', color: '#234694' },
  { name: 'Kallpa', icon: 'K', color: '#007c83', company: kallpa },
  { name: 'Peruana', icon: 'PM', color: '#6946ae', company: { name: 'PERUANA DE MOLDEADOS S.A.C.', ruc: '' } },
  { name: 'Gratry', icon: 'GT', color: '#bd482a', company: partners.find(p => p.ruc === '20100359619') },
  { name: 'Maq-Center', icon: 'MC', color: '#365573', company: partners.find(p => p.ruc === '20603125135') },
];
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
  const [fields, setFields] = useState<Fields>();
  const [profile, setProfile] = useState('Automático');
  const [layout, setLayout] = useState<Layout>('comercial');
  const [section, setSection] = useState(0);
  const [busy, setBusy] = useState<'read' | 'write'>();
  const [error, setError] = useState('');
  const [result, setResult] = useState<ExportResult>();
  const [drag, setDrag] = useState(false);
  const [query, setQuery] = useState('');
  const [partner, setPartner] = useState<Partner>();
  const root = useRef<HTMLDivElement>(null);
  const catalog = useRef<HTMLDialogElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const api = window.electronAPI?.formats;
  const original = layout === 'erp';
  const shown = original ? data?.fields : fields;
  const differs = !!data && !original && normalize(fields?.cliente || '') !== normalize(data.fields.cliente);
  const matches = partners.filter(p => normalize(p.name + p.ruc).includes(normalize(query)));

  useEffect(() => {
    if (active) root.current?.parentElement?.scrollTo(0, 0);
  }, [active]);
  useEffect(() => () => { void api?.clear(); }, [api]);

  function resetResult() { setResult(undefined); setError(''); }
  function restoreCustomer() {
    if (data && partner && fields) {
      const saved = findPartner(data.fields.cliente);
      setFields({ ...fields, ...directoryFields(saved || { name: data.fields.cliente, ruc: '' }), solicitante: data.fields.solicitante });
    }
    setPartner(undefined);
  }
  function chooseProfile(name: string) {
    const target = profiles.find(p => p.name === name)?.company;
    if (target) return selectPartner(target, name);
    setProfile(name);
    setLayout(name === 'Gloria' || (name === 'Automático' && isGloria(data?.fields.cliente || '')) ? 'erp' : 'comercial');
    restoreCustomer();
    resetResult();
  }
  function selectPartner(p: Partner, shortcut = 'Directorio') {
    setPartner(p);
    setProfile(shortcut);
    setLayout('comercial');
    if (fields) setFields({ ...fields, ...directoryFields(p),
      solicitante: data && normalize(p.name) === normalize(data.fields.cliente) ? data.fields.solicitante : '' });
    catalog.current?.close();
    setSection(0);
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
      const next = { ...f, ruc: match?.ruc || '', direccion: match?.address || '' };
      if (partner) Object.assign(next, directoryFields(partner), {
        solicitante: normalize(partner.name) === normalize(f.cliente) ? f.solicitante : '',
      });
      setData(parsed);
      setFields(next);
      if (profile === 'Automático') setLayout(isGloria(f.cliente) ? 'erp' : 'comercial');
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
        <div><h1>Formato</h1><p>Prepara tu cotización para entregar en PDF y Word.</p></div>
        <button className="fm-outline" disabled={!!busy} onClick={() => { setQuery(''); catalog.current?.showModal(); }}>
          <BookOpen size={17} /> Directorio <span>{partners.length}</span>
        </button>
      </div>

      <fieldset disabled={!!busy} className="fm-profiles">
        <div className="fm-row"><h2>Formato por empresa</h2>
          <div className="fm-toggle" role="group" aria-label="Modelo de salida">
            {(['comercial', 'erp'] as const).map(value => (
              <button key={value} aria-pressed={value === layout} onClick={() => {
                if (value === 'erp') restoreCustomer();
                setLayout(value); setProfile(''); resetResult();
              }}>{value === 'erp' ? 'ERP original' : 'Comercial'}</button>
            ))}
          </div>
        </div>
        <div className="fm-logos">
          {profiles.map(p => (
            <button key={p.name} aria-pressed={profile === p.name} onClick={() => chooseProfile(p.name)}>
              <span style={{ color: p.color }}>{p.icon || <Sparkles size={22} />}</span>{p.name}
            </button>
          ))}
          <button aria-pressed={profile === 'Directorio' && !original} onClick={() => { setQuery(''); catalog.current?.showModal(); }}>
            <span><Search size={20} /></span>Más socios
          </button>
        </div>
        <p className="fm-note">{profile === 'Automático' ? 'Gloria conserva el PDF del ERP. Las demás empresas usan el modelo comercial.' :
          original ? 'Se conserva el PDF de origen y se crea su versión editable en Word.' :
          partner ? 'Destinatario · ' + partner.name : 'El modelo comercial usa los datos del PDF. Puedes completar la ficha antes de exportar.'}</p>
      </fieldset>

      <div className="fm-grid">
        <div className="fm-stack">
          <section className="fm-card">
            <div className="fm-row"><h2>PDF del ERP</h2>
              {data && <button className="fm-link" disabled={!!busy} onClick={() => {
                setData(undefined); setFields(undefined); setPartner(undefined); setProfile('Automático');
                setLayout('comercial'); resetResult(); void api?.clear();
              }}><X size={14}/> Quitar</button>}
            </div>
            <label className={'fm-drop' + (drag ? ' over' : '') + (data ? ' loaded' : '')}
              onDragOver={e => { e.preventDefault(); if (!busy) setDrag(true); }}
              onDragLeave={() => setDrag(false)} onDrop={e => {
                e.preventDefault(); setDrag(false);
                if (e.dataTransfer.files.length !== 1) return setError('Suelta un solo PDF del ERP.');
                void read(e.dataTransfer.files[0]);
              }}>
              <input type="file" accept=".pdf" aria-label="Cargar PDF del ERP" disabled={!!busy}
                onChange={e => { void read(e.target.files?.[0]); e.target.value = ''; }} />
              {busy === 'read' ? <LoaderCircle className="animate-spin" /> : <img src={pdfIcon} alt="" />}
              <strong>{busy === 'read' ? 'Leyendo partidas…' : drag ? 'Suelta el PDF aquí' : data?.name || 'Arrastra tu PDF o selecciona un archivo'}</strong>
              {data ? <span>{data.codigo} · {data.partidas.length} partidas</span> :
                <span><UploadCloud size={15} /> PDF con texto seleccionable · Hasta 60 MB</span>}
            </label>
            {data && <div className="fm-summary"><span>Valor de la oferta</span>
              <b>{data.moneda} {Number(data.totales.total).toLocaleString('en-US', { minimumFractionDigits: 2 })}</b></div>}
            {data?.avisos.map(msg => <p className="fm-warn" key={msg}><CircleAlert size={16}/>{msg}</p>)}
            {differs && <p className="fm-warn">El cliente original es {data?.fields.cliente}. Revisa el destinatario.</p>}
          </section>

          {data && fields && !original && <fieldset className="fm-card" disabled={!!busy}>
            <div className="fm-tabs">{sections.map((s, i) => <button key={s.title} aria-pressed={section === i}
              onClick={() => setSection(i)}>{s.title}</button>)}</div>
            <div className="fm-fields">
              {sections[section].keys.map(key => {
                const props = {
                  value: fields[key], maxLength: 8000, placeholder: key === 'alcance' ? fields.descripcion : 'Completar',
                  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                    const value = e.target.value;
                    if (key === 'cliente') {
                      const saved = findPartner(value);
                      setFields({ ...fields, cliente: value, ruc: saved?.ruc || '', direccion: saved?.address || '' });
                      setProfile(''); setPartner(undefined);
                    } else setFields({ ...fields, [key]: value });
                    resetResult();
                  },
                };
                return <label key={key} className={section === 1 || ['direccion', 'descripcion', 'cliente', 'ruc'].includes(key) ? 'wide' : ''}>
                  {labels[key]}
                  {section === 1 || key === 'descripcion' ? <textarea {...props} rows={2} /> :
                    <input {...props} inputMode={key === 'ruc' ? 'numeric' : 'text'} maxLength={key === 'ruc' ? 11 : 500} />}
                </label>;
              })}
            </div>
            <p className="fm-note">{section === 1 ? 'Escribe un punto por línea. Si dejas el alcance vacío, se usará el asunto.' :
              'Los campos sin datos se indican con un guion. La firma queda pendiente.'}</p>
          </fieldset>}
          {(!data || original) && <section className="fm-card fm-info">
            <h2>{data ? data.fields.cliente : 'Archivos de salida'}</h2>
            {data && <p>{data.fields.descripcion}</p>}
            <div><FileText size={19}/><b>PDF</b><span>{original ? 'Copia del original' : 'Modelo COM-FR-001'}</span></div>
            <div><FileText size={19}/><b>Word</b><span>Tablas editables</span></div>
          </section>}
        </div>

        <section className="fm-card fm-preview">
          <div className="fm-row"><h2>{data ? 'Vista previa' : 'Modelo de salida'}</h2>
            <button className="fm-link" onClick={() => viewer.current?.showModal()}><Eye size={16}/> {data ? 'Ver partidas' : 'Ampliar'}</button>
          </div>
          <FormatPreview data={data} fields={shown} original={original} />
          <button className="fm-primary" disabled={!data || !!busy} onClick={generate}>
            {busy === 'write' ? <LoaderCircle className="animate-spin" size={18}/> : <Download size={18}/>}
            {busy === 'write' ? 'Generando documentos…' : 'Generar PDF y Word'}
          </button>
          {error && <p role="alert" className="fm-warn"><CircleAlert size={16}/>{error}</p>}
          {result && <div className="fm-saved" role="status"><p><Check size={16}/> Documentos guardados</p>
            <div><button onClick={() => open('pdf')}>PDF <ArrowUpRight size={14}/></button>
              <button onClick={() => open('docx')}>Word <ArrowUpRight size={14}/></button>
              <button title={result.folder} onClick={() => open('folder')}><FolderOpen size={15}/> Carpeta</button></div>
          </div>}
        </section>
      </div>

      <dialog className="fm-dialog light-scroll" ref={catalog} aria-label="Directorio local">
        <div className="fm-row"><h2>Directorio de socios</h2><button aria-label="Cerrar directorio" onClick={() => catalog.current?.close()}><X size={20}/></button></div>
        <p>Elige una razón social para completar el cliente y el RUC en la propuesta comercial.</p>
        <label className="fm-search"><Search size={16}/><input aria-label="Buscar socio" placeholder="Buscar por nombre o RUC"
          value={query} onChange={e => setQuery(e.target.value)} /></label>
        <div className="fm-list light-scroll">
          {matches.map(p =>
            <button key={p.ruc} onClick={() => selectPartner(p)}>
              <Building2 size={18}/><span>{p.name}<small>RUC {p.ruc} · {p.role}</small></span><ChevronRight size={16}/>
            </button>)}
          {!matches.length && <p>Sin coincidencias.</p>}
        </div>
      </dialog>
      <dialog className="fm-dialog fm-large light-scroll" ref={viewer} aria-label="Revisión de la propuesta">
        <div className="fm-row"><h2>{data ? data.codigo : 'Modelo de salida'}</h2><button aria-label="Cerrar vista previa" onClick={() => viewer.current?.close()}><X size={20}/></button></div>
        <p>Vista de contenido. La paginación se ajusta al generar los archivos.</p>
        <FormatPreview data={data} fields={shown} original={original} full />
      </dialog>
    </div>
  );
}
