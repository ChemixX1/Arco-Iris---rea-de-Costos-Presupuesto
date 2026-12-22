import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { excelExtensions } from '../../quotes';
import excelIcon from '../../assets/excel.svg';
import pdfIcon from '../../assets/pdf.svg';

interface Props {
  original?: File;
  pdf?: File;
  disabled: boolean;
  select: (files: File[], isPdf: boolean) => void;
  remove: (isPdf: boolean) => void;
}

function fileSize(file: File) {
  return file.size < 1048576
    ? Math.ceil(file.size / 1024) + ' KB'
    : (file.size / 1048576).toLocaleString('es-PE', { maximumFractionDigits: 2 }) + ' MB';
}

function PlusIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 12H21" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor" />
      <path d="M12 21V3" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor" />
    </svg>
  );
}

function UploadCard({
  isPdf,
  file,
  disabled,
  select,
  remove,
}: {
  isPdf: boolean;
  file?: File;
  disabled: boolean;
  select: (files: File[], isPdf: boolean) => void;
  remove: (isPdf: boolean) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const title = isPdf ? 'Cotización del ERP' : 'Archivo Original (Opcional)';
  const hint = isPdf
    ? 'Selecciona o arrastra el PDF del ERP con texto seleccionable.'
    : 'Se comparan las unidades y metrados. El Excel se guarda junto al PDF sin modificarlo.';
  const label = (file ? 'Cambiar ' : 'Añadir ') + (isPdf ? 'PDF del ERP' : 'Excel original');

  return (
    <div className="fm-file">
      <div
        className={`fm-drop${dragging ? ' is-dragging' : ''}${file ? ' has-file' : ''}`}
        onDragOver={event => {
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
          setDragging(!disabled);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          if (!disabled) select(Array.from(event.dataTransfer.files), isPdf);
        }}
      >
        <input
          type="file"
          aria-label={label}
          title={file?.name || hint}
          multiple={false}
          accept={isPdf ? '.pdf' : excelExtensions.join(',')}
          disabled={disabled}
          onChange={event => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            if (files.length) select(files, isPdf);
          }}
        />
        <div className={`fm-upload-face ${isPdf ? 'is-pdf' : 'is-excel'}`}>
          <img
            src={isPdf ? pdfIcon : excelIcon}
            alt=""
            draggable={false}
            className="fm-upload-icon"
          />
          {file && (
            <strong className="fm-upload-name" title={file.name}>
              {file.name} · {fileSize(file)}
            </strong>
          )}
          <span className="fm-add-btn">
            {file ? (
              <>
                <RefreshCw size={18} strokeWidth={2.2} aria-hidden="true" />
                Cambiar archivo
              </>
            ) : (
              <>
                <PlusIcon />
                Añadir archivo
              </>
            )}
          </span>
          <span className="fm-file-caption">{title}</span>
        </div>
        {file && (
          <button
            type="button"
            className="fm-remove-file"
            disabled={disabled}
            aria-label={'Quitar ' + file.name}
            title="Quitar archivo"
            onClick={() => remove(isPdf)}
          >
            <X size={17} strokeWidth={2.4} />
          </button>
        )}
      </div>
    </div>
  );
}

export function FormatFiles({ original, pdf, disabled, select, remove }: Props) {
  return (
    <section className="fm-files-card" aria-labelledby="fm-files-title">
      <h2 id="fm-files-title" className="fm-files-title">Selecciona tu archivo</h2>
      <div className="fm-pickers">
        <UploadCard isPdf={false} file={original} disabled={disabled} select={select} remove={remove} />
        <UploadCard isPdf={true} file={pdf} disabled={disabled} select={select} remove={remove} />
      </div>
    </section>
  );
}
