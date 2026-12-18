import excelIcon from '../../assets/excel.svg';
import pdfIcon from '../../assets/pdf.svg';

export function FileArt({ pdf, small = false }: { pdf: boolean; small?: boolean }) {
  return (
    <img
      src={pdf ? pdfIcon : excelIcon}
      alt=""
      draggable={false}
      className={small ? 'qt-mini' : 'qt-art'}
    />
  );
}
