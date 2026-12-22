import { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, FolderOpen, LoaderCircle } from 'lucide-react';
import type { FormatsAPI, FormatSource, ExportResult, OutputKind } from '../../formats';
import excelIcon from '../../assets/excel.svg';
import pdfIcon from '../../assets/pdf.svg';
import wordIcon from '../../assets/word.svg';
import { FormatSummary } from './FormatFiles';

type PreviewAPI = Pick<FormatsAPI, 'preview'>;

function PdfPreview({ api }: { api: PreviewAPI }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let src = '';
    api.preview().then(bytes => {
      if (!active) return;
      src = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
      setUrl(src);
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [api]);

  return (
    <section className="fm-pdf">
      <h2>Vista previa</h2>
      {failed ? <p role="alert" className="fm-warn">No se pudo cargar la vista previa. Usa el botón PDF para abrir el archivo guardado.</p>
        : url ? <iframe title="Vista previa de la cotización generada" src={url + '#toolbar=0&navpanes=0&view=FitH'} />
          : <LoaderCircle className="animate-spin" aria-label="Cargando PDF" />}
    </section>
  );
}

interface Props {
  saved: { data: FormatSource; result: ExportResult };
  api: PreviewAPI;
  error: string;
  open: (kind: OutputKind) => void;
  demo?: boolean;
}

export function FormatReview({ saved, api, error, open, demo }: Props) {
  return (
    <div className="fm-review">
      <section className="fm-result">
        <div className="fm-row">
          <h2>{saved.data.codigo} · {saved.data.fields.cliente}</h2>
          <div className="fm-saved" role="status">
            <span><CheckCircle2 size={17} /> {demo ? 'Simulación' : 'Guardado'}</span>
            <button type="button" onClick={() => open('pdf')}><img src={pdfIcon} alt="" />PDF</button>
            <button type="button" onClick={() => open('docx')}><img src={wordIcon} alt="" />Word</button>
            {saved.result.excel && <button type="button" title={saved.result.excel} onClick={() => open('excel')}>
              <img src={excelIcon} alt="" />Excel</button>}
          </div>
        </div>
        {demo ? <p className="fm-path">Archivos de ejemplo · Sin guardar en OneDrive</p> :
        <button type="button" className="fm-link fm-path" title={saved.result.folder} onClick={() => open('folder')}>
          <FolderOpen size={17} />Abrir carpeta · {saved.result.folder.split(/[\\/]/).slice(-3).join(' / ')}
        </button>}
        {error && <p role="alert" className="fm-warn"><CircleAlert size={16} />{error}</p>}
        <FormatSummary data={saved.data} />
      </section>
      <PdfPreview api={api} />
    </div>
  );
}
