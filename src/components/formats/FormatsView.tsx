import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, Check, CircleAlert, Download, Eye, FolderOpen, LoaderCircle, X,
} from 'lucide-react';
import { normalize, type Partner } from '../../data/partners';
import { findFormatPartner } from '../../data/formatPartners';
import { isExcel } from '../../quotes';
import { maxFormatBytes, termNames, type Fields, type FormatSource, type FormatStage, type ExportResult, type OutputKind } from '../../formats';
import pdfIcon from '../../assets/pdf.svg';
import wordIcon from '../../assets/word.svg';
import { CompanyCarousel } from './CompanyCarousel';
import { FormatEditor, type AssistantState } from './FormatEditor';
import { FormatFiles } from './FormatFiles';
import { FormatPreview } from './FormatPreview';
import './formats.css';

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
  const [original, setOriginal] = useState<File>();
  const [pdf, setPdf] = useState<File>();
  const [stage, setStage] = useState<FormatStage>();
  const [busy, setBusy] = useState<'read' | 'write'>();
  const [assistant, setAssistant] = useState<AssistantState>();
  const [error, setError] = useState('');
  const [result, setResult] = useState<ExportResult>();
  const [pendingCustomer, setPendingCustomer] = useState<Partner>();
  const previousPdf = useRef<FormatSource | undefined>(undefined);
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
    const source = data ?? previousPdf.current;
    if (source && fields) setFields({ ...fields, ...customer(source.fields, next) });
    else setPendingCustomer(next);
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

  function changeFile(isPdf: boolean, file?: File) {
    if (busy) return;
    request.current++;
    setAssistant(undefined);
    setData(undefined);
    resetResult();
    if (isPdf) {
      // Una nueva cotización nunca hereda el Excel de una ya procesada.
      if (data || previousPdf.current) setOriginal(undefined);
      previousPdf.current = undefined;
      setPdf(file);
      setFields(undefined);
    } else {
      // Corregir o quitar el Excel conserva la edición del mismo PDF.
      if (data) previousPdf.current = data;
      setOriginal(file);
    }
    if (data) void api?.clear();
  }

  function select(files: File[], isPdf: boolean) {
    if (busy) return;
    const file = files[0];
    if (files.length !== 1) return setError('Selecciona un solo archivo por recuadro.');
    if (file.name.startsWith('~$') || !(isPdf ? /\.pdf$/i.test(file.name) : isExcel(file.name)))
      return setError(isPdf ? 'Selecciona el PDF del ERP.' : 'Selecciona el libro de Excel original.');
    if (!file.size || file.size > maxFormatBytes) return setError('Elige un archivo válido de hasta 60 MB.');
    changeFile(isPdf, file);
  }

  async function read() {
    if (!pdf || busy) return;
    if (!api) return setError('Abre la aplicación de escritorio para analizar los archivos.');
    setBusy('read');
    setStage(original ? 'excel' : 'pdf');
    resetResult();
    try {
      const parsed = await api.read(pdf, original, setStage);
      setData(parsed);
      const previous = previousPdf.current;
      const samePdf = previous?.codigo === parsed.codigo && previous.fields.cliente === parsed.fields.cliente;
      setFields(current => samePdf && current ? current : { ...parsed.fields, ...customer(parsed.fields, pendingCustomer) });
      previousPdf.current = undefined;
      setPendingCustomer(undefined);
      void complete(parsed);
    } catch (e) { setError(getError(e)); }
    finally { setBusy(undefined); setStage(undefined); }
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
      <div className="fm-head"><h1>Formato de cotización</h1></div>
      <CompanyCarousel selected={selected} disabled={!!busy} onSelect={toggleCompany} />
      <FormatFiles original={original} pdf={pdf} data={data} disabled={!!busy} stage={stage}
        select={select} remove={changeFile} start={read} error={data ? '' : error} />

      {data && fields && <>
        {differs && <p className="fm-warn">
          <CircleAlert size={16} /> El cliente original es {data.fields.cliente}. Revisa el destinatario.
          <button className="fm-link" type="button" disabled={!!busy} onClick={() => {
            setFields({ ...fields, ...customer(data.fields) });
            setPendingCustomer(undefined);
            resetResult();
          }}>Restaurar</button>
        </p>}
        <FormatEditor fields={fields} disabled={!!busy} assistant={assistant} edited={edited}
          change={next => { setFields(next); resetResult(); }} resetTerms={resetTerms} />

        <section className="fm-card fm-preview">
          <div className="fm-row">
            <h2>Vista previa</h2>
            <button type="button" className="fm-link" onClick={() => viewer.current?.showModal()}>
              <Eye size={16} /> Ampliar
            </button>
          </div>
          <div className="fm-large fm-reader light-scroll" tabIndex={0} role="region" aria-label="Propuesta completa">
            <FormatPreview data={data} fields={fields} full />
          </div>
          <p className="fm-note">La distribución por páginas se ajusta al generar los documentos.</p>
          <button type="button" className="fm-primary" disabled={!!busy} onClick={generate}>
            {busy === 'write' ? <LoaderCircle className="animate-spin" size={18} /> : <Download size={18} />}
            {busy === 'write' ? 'Procesando documentos…' : 'Generar PDF y Word'}
            <img src={pdfIcon} alt="" /><img src={wordIcon} alt="" />
          </button>
          {error && <p role="alert" className="fm-warn"><CircleAlert size={16} />{error}</p>}
          {result && (
            <div className="fm-saved" role="status">
              <p><Check size={16} /> Documentos guardados</p>
              <div>
                <button type="button" onClick={() => open('pdf')}><img src={pdfIcon} alt="" />PDF <ArrowUpRight size={14} /></button>
                <button type="button" onClick={() => open('docx')}><img src={wordIcon} alt="" />Word <ArrowUpRight size={14} /></button>
                <button type="button" title={result.folder} onClick={() => open('folder')}><FolderOpen size={15} /> Carpeta</button>
              </div>
            </div>
          )}
        </section>

        <dialog className="fm-dialog fm-large light-scroll" ref={viewer} aria-label="Revisión de la propuesta">
          <div className="fm-row">
            <h2>{data.codigo}</h2>
            <button type="button" aria-label="Cerrar vista previa" onClick={() => viewer.current?.close()}><X size={20} /></button>
          </div>
          <FormatPreview data={data} fields={fields} full />
        </dialog>
      </>}
    </div>
  );
}
