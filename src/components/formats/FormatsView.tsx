import { useEffect, useRef, useState } from 'react';
import { FilePlus2, FolderOpen } from 'lucide-react';
import { normalize, type Partner } from '../../data/partners';
import { findFormatPartner } from '../../data/formatPartners';
import { isExcel } from '../../quotes';
import { maxFormatBytes, type Fields, type FormatSource, type FormatStage, type ExportResult, type OutputKind } from '../../formats';
import formatIcon from '../../assets/quote-format.svg';
import { FormatSimulation, simulation } from './FormatSimulation';
import { FormatReview } from './FormatReview';
import { CompanyCarousel } from './CompanyCarousel';
import { FormatFiles } from './FormatFiles';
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

interface SavedQuote {
  data: FormatSource;
  result: ExportResult;
}

export function FormatsView({ active }: { active: boolean }) {
  const [example, setExample] = useState<SavedQuote>();
  const [original, setOriginal] = useState<File>();
  const [pdf, setPdf] = useState<File>();
  const [stage, setStage] = useState<FormatStage>();
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<SavedQuote>();
  const [selected, setSelected] = useState<Partner>();
  const root = useRef<HTMLDivElement>(null);
  const api = simulation ? undefined : window.electronAPI?.formats;
  const preview = simulation ?? api;

  useEffect(() => {
    if (active) root.current?.parentElement?.scrollTo(0, 0);
  }, [active, saved]);
  useEffect(() => () => { void api?.clear(); }, [api]);

  useEffect(() => {
    if (!example || !stage) return;
    const next = { excel: 'pdf', pdf: 'units', units: 'export', export: undefined } as const;
    const timer = window.setTimeout(() => {
      setStage(next[stage]);
      if (stage === 'export') {
        setSaved(example);
        setExample(undefined);
      }
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [example, stage]);

  function reset() {
    setSelected(undefined);
    setOriginal(undefined);
    setPdf(undefined);
    setSaved(undefined);
    setError('');
    void api?.clear();
  }

  function changeFile(isPdf: boolean, file?: File) {
    if (stage) return;
    setError('');
    if (isPdf) setPdf(file);
    else setOriginal(file);
  }

  function select(files: File[], isPdf: boolean) {
    if (stage) return;
    const file = files[0];
    if (files.length !== 1) return setError('Selecciona un solo archivo por recuadro.');
    if (file.name.startsWith('~$') || !(isPdf ? /\.pdf$/i.test(file.name) : isExcel(file.name)))
      return setError(isPdf ? 'Selecciona el PDF del ERP.' : 'Selecciona el libro de Excel original.');
    if (!file.size || file.size > maxFormatBytes) return setError('Elige un archivo válido de hasta 60 MB.');
    changeFile(isPdf, file);
  }

  async function generate() {
    if (stage || example) return;
    if (simulation) {
      setError('');
      try { setExample(await simulation.sample()); }
      catch (e) { setError(getError(e)); }
      return;
    }
    if (!pdf) return;
    if (!api) return setError('Abre la aplicación de escritorio para generar la cotización.');
    setStage(original ? 'excel' : 'pdf');
    setError('');
    try {
      const parsed = await api.read(pdf, original, setStage);
      const fields = { ...parsed.fields, ...customer(parsed.fields, selected) };
      const differs = normalize(fields.cliente) !== normalize(parsed.fields.cliente)
        || (parsed.fields.ruc && fields.ruc !== parsed.fields.ruc);
      if (differs && !window.confirm('El PDF indica ' + (parsed.fields.cliente || 'un cliente sin identificar')
        + '. ¿Generar y guardar la cotización para ' + fields.cliente + '?')) return;
      const issues = parsed.incidencias || [];
      if (issues.length && !window.confirm(issues.join('\n') +
        '\n\n¿Generar la cotización conservando los parciales del PDF original?')) return;
      setStage('export');
      const result = await api.exportPair({ id: parsed.id, fields, conservarImportes: issues.length > 0 });
      setSaved({ data: { ...parsed, fields }, result });
    } catch (e) { setError(getError(e)); }
    finally { setStage(undefined); }
  }

  function open(kind: OutputKind) {
    if (simulation) {
      if (saved) simulation.download(saved.result, kind);
      return;
    }
    if (!api) return setError('Abre la aplicación de escritorio para acceder a los archivos.');
    setError('');
    api.open(kind).catch(e => setError(getError(e)));
  }

  if (!active) return null;
  return (
    <div className="fm" ref={root} onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
      <header className="fm-row fm-head">
        <button type="button" disabled={!!stage || (!!simulation && !saved)} onClick={saved ? reset : () => open('proformas')}>
          {saved ? <><FilePlus2 size={18} />Nueva cotización</> : <><FolderOpen size={18} />Abrir proformas</>}
        </button>
        <h1><img src={formatIcon} alt="" draggable={false} />Formato de cotización</h1>
      </header>
      {saved && preview ? (
        <FormatReview saved={saved} api={preview} demo={!!simulation} error={error} open={open} />
      ) : (
        <div className="fm-setup">
          <CompanyCarousel selected={selected} disabled={!!stage} onSelect={company => {
            setSelected(company === selected ? undefined : company);
            setError('');
          }} />
          <FormatFiles original={original} pdf={pdf} disabled={!!stage} stage={stage} simulate={!!simulation}
            select={select} remove={changeFile} start={generate} error={error} />
        </div>
      )}
      {simulation && example && !stage && <FormatSimulation data={example.data}
        close={() => setExample(undefined)} start={() => setStage('excel')} />}
    </div>
  );
}
