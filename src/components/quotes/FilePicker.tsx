import { useState, type ReactNode } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { excelExtensions } from '../../quotes';
import { FileArt } from './FileArt';
import './quotes.css';

export function FilePicker({ pdf, disabled, onSelect, multiple = true, file, hint, children }: {
  pdf: boolean;
  disabled: boolean;
  onSelect: (files: File[], pdf: boolean) => void;
  multiple?: boolean;
  file?: File;
  hint?: string;
  children?: ReactNode;
}) {
  const [drag, setDrag] = useState(false);
  const label = (file ? 'Cambiar ' : 'Cargar ') + (pdf ? 'PDF' : 'Excel');
  return (
    <div className={`qt-picker ${pdf ? 'qt-pdf' : 'qt-excel'}${drag ? ' is-dragging' : ''}`}
      onDragOver={event => {
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
        setDrag(!disabled);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={event => {
        event.preventDefault();
        setDrag(false);
        if (!disabled) onSelect(Array.from(event.dataTransfer.files), pdf);
      }}>
      <input type="file" aria-label={label} title={file?.name || hint || label} multiple={multiple}
        accept={pdf ? '.pdf' : excelExtensions.join(',')} disabled={disabled}
        onChange={event => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length) onSelect(files, pdf);
        }} />
      <div className="qt-picker-face">
        <FileArt pdf={pdf} />
        {children ?? <>
          {file && <strong className="qt-picker-name">{file.name}</strong>}
          <span className="qt-select">{file ? <RefreshCw size={15} /> : <Plus size={17} />} {label}</span>
        </>}
      </div>
    </div>
  );
}
