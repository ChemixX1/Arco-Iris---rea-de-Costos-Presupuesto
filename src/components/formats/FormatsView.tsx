import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { normalize, type Partner } from '../../data/partners';
import { findFormatPartner, formatCompanies } from '../../data/formatPartners';
import { isExcel } from '../../quotes';
import {
  maxFormatBytes,
  maxHistoryEntries,
  type Fields,
  type FormatHistorySummary,
  type FormatStage,
  type OutputKind,
} from '../../formats';
import formatIcon from '../../assets/quote-format.svg';
import '@fontsource/anta/400.css';
import { QuoteNotices, useQuoteError } from '../quotes/QuoteNotices';
import { useConfirmation } from '../ConfirmationDialog';
import { CompanyCarousel } from './CompanyCarousel';
import { FormatFiles } from './FormatFiles';
import {
  buildFormatRows,
  createFormatRows,
  FormatProcess,
  type FormatProcessStep,
  type FormatStepRow,
} from './FormatProcess';
import { FormatHistory } from './FormatHistory';
import { FormatHistoryModal } from './FormatHistoryModal';
import '../quotes/quotes.css';
import './formats.css';

const HISTORY_CACHE_KEY = 'arco-iris.format-history.v1';
const INITIAL_HISTORY_BATCH = 10;
const NEXT_HISTORY_BATCH = 20;

function readCachedHistory(): FormatHistorySummary[] {
  try {
    const raw = localStorage.getItem(HISTORY_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.every(item => item && typeof item.id === 'string' && typeof item.codigo === 'string')
    ) {
      return parsed.slice(0, maxHistoryEntries);
    }
  } catch {
    // Ignore storage read errors or stale cache shapes.
  }
  return [];
}

function writeCachedHistory(items: FormatHistorySummary[]) {
  try {
    localStorage.setItem(HISTORY_CACHE_KEY, JSON.stringify(items.slice(0, maxHistoryEntries)));
  } catch {
    // Ignore storage quota errors.
  }
}

function getError(e: unknown) {
  return e instanceof Error
    ? e.message.replace(/^.*?Error: /, '')
    : 'No se pudo completar la operación.';
}

function customer(original: Fields, choice?: Partner) {
  const match = findFormatPartner(original.cliente, original.ruc);
  if (choice && choice !== match) {
    return {
      cliente: choice.name,
      ruc: choice.ruc,
      direccion: choice.address || '',
      solicitante: '',
    };
  }
  return {
    cliente: original.cliente,
    solicitante: original.solicitante,
    ruc: original.ruc || match?.ruc || '',
    direccion: original.direccion || match?.address || '',
  };
}

function SearchIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 38 38" fill="none" aria-hidden="true">
      <path
        d="M33.2501 33.25L26.1472 26.1345M30.0834 16.625C30.0834 20.1944 28.6655 23.6175 26.1416 26.1415C23.6176 28.6654 20.1945 30.0833 16.6251 30.0833C13.0557 30.0833 9.63253 28.6654 7.1086 26.1415C4.58468 23.6175 3.16675 20.1944 3.16675 16.625C3.16675 13.0556 4.58468 9.63244 7.1086 7.10851C9.63253 4.58458 13.0557 3.16666 16.6251 3.16666C20.1945 3.16666 23.6176 4.58458 26.1416 7.10851C28.6655 9.63244 30.0834 13.0556 30.0834 16.625Z"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
        strokeOpacity="0.99"
      />
    </svg>
  );
}

const stageProgress: Record<FormatStage, number> = {
  excel: 18,
  pdf: 42,
  units: 62,
  export: 86,
  save: 97,
};

export function FormatsView({ active }: { active: boolean }) {
  return (
    <QuoteNotices active={active}>
      <FormatsPanel active={active} />
    </QuoteNotices>
  );
}

function FormatsPanel({ active }: { active: boolean }) {
  const notify = useQuoteError();
  const confirm = useConfirmation();
  const [companyQuery, setCompanyQuery] = useState('');
  const [selected, setSelected] = useState<Partner>();
  const [original, setOriginal] = useState<File>();
  const [pdf, setPdf] = useState<File>();

  const [rows, setRows] = useState<FormatStepRow[]>(createFormatRows);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [readyEntry, setReadyEntry] = useState<FormatHistorySummary>();

  const [history, setHistory] = useState<FormatHistorySummary[]>(readCachedHistory);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [inspectedEntry, setInspectedEntry] = useState<FormatHistorySummary>();

  const root = useRef<HTMLDivElement>(null);
  const completeTimer = useRef<number | undefined>(undefined);
  const historyTimer = useRef<number | undefined>(undefined);
  const historyRaf = useRef<number | undefined>(undefined);
  const historyRequest = useRef(0);
  const api = window.electronAPI?.formats;

  const matchingCompanies = useMemo(() => {
    const term = normalize(companyQuery);
    if (!term) return formatCompanies;
    return formatCompanies.filter(company =>
      [normalize(company.name), normalize(company.label), company.ruc].some(val =>
        val.includes(term),
      ),
    );
  }, [companyQuery]);

  useEffect(() => {
    if (active) root.current?.parentElement?.scrollTo(0, 0);
  }, [active]);

  useEffect(() => {
    return () => {
      window.clearTimeout(completeTimer.current);
      window.clearTimeout(historyTimer.current);
      if (historyRaf.current !== undefined) window.cancelAnimationFrame(historyRaf.current);
      historyRequest.current++;
      void api?.clear();
    };
  }, [api]);

  const loadHistory = useCallback(async (deferred = false) => {
    const request = ++historyRequest.current;
    window.clearTimeout(historyTimer.current);
    if (historyRaf.current !== undefined) {
      window.cancelAnimationFrame(historyRaf.current);
      historyRaf.current = undefined;
    }

    if (!api) {
      setHistoryError('Abre la aplicación de escritorio para consultar los archivos guardados.');
      return;
    }

    const run = async () => {
      if (request !== historyRequest.current) return;
      setHistoryLoading(true);
      setHistoryError('');
      try {
        // Primero trae los últimos historiales para que la vista responda al instante.
        const firstPage = await api.historyPage({ offset: 0, limit: INITIAL_HISTORY_BATCH });
        if (request !== historyRequest.current) return;
        let accumulated = firstPage.items;
        setHistory(accumulated);
        writeCachedHistory(accumulated);

        if (!firstPage.hasMore) {
          setHistoryLoading(false);
          return;
        }

        const loadNextChunk = (offset: number) => {
          historyTimer.current = window.setTimeout(async () => {
            if (request !== historyRequest.current) return;
            try {
              const page = await api.historyPage({ offset, limit: NEXT_HISTORY_BATCH });
              if (request !== historyRequest.current) return;
              const seen = new Set(accumulated.map(item => item.id));
              accumulated = [...accumulated, ...page.items.filter(item => !seen.has(item.id))];
              setHistory(accumulated);
              writeCachedHistory(accumulated);
              if (page.hasMore) {
                loadNextChunk(offset + page.items.length);
              } else {
                setHistoryLoading(false);
              }
            } catch (e) {
              if (request === historyRequest.current) {
                setHistoryError(getError(e));
                setHistoryLoading(false);
              }
            }
          }, 110);
        };

        loadNextChunk(firstPage.items.length);
      } catch (e) {
        if (request === historyRequest.current) {
          setHistoryError(getError(e));
          setHistoryLoading(false);
        }
      }
    };

    if (deferred) {
      // Deja que primero pinte la interfaz principal antes de leer el historial.
      historyRaf.current = window.requestAnimationFrame(() => {
        historyRaf.current = undefined;
        historyTimer.current = window.setTimeout(() => void run(), 60);
      });
    } else {
      void run();
    }
  }, [api]);

  // Prepara el historial al entrar en la aplicación, aunque Formato esté cerrado.
  useEffect(() => {
    void loadHistory(true);
  }, [loadHistory]);

  useEffect(() => {
    if (active) void loadHistory(true);
  }, [active, loadHistory]);

  function finishWithEntry(entry: FormatHistorySummary, historyWarning?: string) {
    historyRequest.current++;
    window.clearTimeout(historyTimer.current);
    setHistoryLoading(false);
    setHistoryError(historyWarning ?? '');
    if (historyWarning) notify(historyWarning);
    setRows(buildFormatRows('save', 'done', { hasExcel: !!entry.excelName }));
    setProgress(100);
    setRunning(false);
    setHasError(false);
    setCompleting(true);
    if (!historyWarning) {
      setHistory(current => {
        const updated = [entry, ...current.filter(item => item.id !== entry.id)].slice(0, maxHistoryEntries);
        writeCachedHistory(updated);
        return updated;
      });
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    completeTimer.current = window.setTimeout(() => {
      setCompleting(false);
      setReadyEntry(entry);
    }, reduced ? 400 : 1250);
  }

  function resetProcess() {
    window.clearTimeout(completeTimer.current);
    setRunning(false);
    setCompleting(false);
    setHasError(false);
    setProgress(0);
    setRows(createFormatRows());
    setReadyEntry(undefined);
    notify('');
  }

  function resetAll() {
    resetProcess();
    setCompanyQuery('');
    setSelected(undefined);
    setOriginal(undefined);
    setPdf(undefined);
    void api?.clear();
  }

  function changeFile(isPdf: boolean, file?: File) {
    if (running || completing) return;
    notify('');
    if (readyEntry || hasError) resetProcess();
    if (isPdf) setPdf(file);
    else setOriginal(file);
  }

  function selectFile(files: File[], isPdf: boolean) {
    if (running || completing) return;
    const file = files[0];
    if (files.length !== 1) return notify('Selecciona un solo archivo por recuadro.');
    if (
      file.name.startsWith('~$') ||
      !(isPdf ? /\.pdf$/i.test(file.name) : isExcel(file.name))
    ) {
      return notify(
        isPdf ? 'Selecciona el PDF del ERP.' : 'Selecciona el libro de Excel original.',
      );
    }
    if (!file.size || file.size > maxFormatBytes) {
      return notify('Elige un archivo válido de hasta 60 MB.');
    }
    changeFile(isPdf, file);
  }

  async function generate() {
    if (running || completing || !pdf) return;
    if (!api) return notify('Abre la aplicación de escritorio para generar la cotización.');
    if (!selected) return notify('Selecciona la empresa en los contenedores antes de generar la cotización.');

    window.clearTimeout(completeTimer.current);
    notify('');
    setReadyEntry(undefined);
    setHasError(false);
    setRunning(true);

    const hasExcel = !!original;
    let currentStep: FormatProcessStep = hasExcel ? 'excel' : 'pdf';
    const reportStage = (stage: FormatStage) => {
      currentStep = stage;
      setRows(buildFormatRows(stage, 'active', { hasExcel }));
      setProgress(stageProgress[stage]);
    };

    reportStage(hasExcel ? 'excel' : 'pdf');

    try {
      const parsed = await api.read(pdf, original, reportStage);
      currentStep = 'validate';
      setRows(buildFormatRows('validate', 'active', { hasExcel }));
      setProgress(72);
      const completion = await api.complete(parsed.id).catch(() => null);

      const fields = { ...parsed.fields, ...(completion?.fields ?? {}), ...customer(parsed.fields, selected) };
      const differs =
        normalize(fields.cliente) !== normalize(parsed.fields.cliente) ||
        (parsed.fields.ruc && fields.ruc !== parsed.fields.ruc);
      if (differs) {
        setRows(
          buildFormatRows('validate', 'paused', {
            hasExcel,
            pausedNote: 'Confirmar cliente',
          }),
        );
        const accepted = await confirm(
          'El PDF indica ' +
            (parsed.fields.cliente || 'un cliente sin identificar') +
            '. ¿Generar y guardar la cotización para ' +
            fields.cliente +
            '?',
        );
        if (!accepted) {
          resetProcess();
          return;
        }
      }

      const issues = parsed.incidencias || [];
      if (issues.length) {
        setRows(
          buildFormatRows('validate', 'paused', {
            hasExcel,
            pausedNote: 'Revisar importes',
          }),
        );
        const accepted = await confirm(
          issues.join('\n') +
            '\n\n¿Generar la cotización conservando los parciales del PDF original?',
        );
        if (!accepted) {
          resetProcess();
          return;
        }
      }

      reportStage('export');
      const result = await api.exportPair({
        id: parsed.id,
        fields,
        conservarImportes: issues.length > 0,
        company: selected ? { ruc: selected.ruc, label: selected.label, name: selected.name } : undefined,
      }, reportStage);
      finishWithEntry(result.entry, result.historyWarning);
    } catch (e) {
      const reason = getError(e);
      notify(reason);
      setHasError(true);
      setRunning(false);
      setRows(buildFormatRows(currentStep, 'error', { hasExcel, error: reason }));
    }
  }

  function openCurrent(kind: OutputKind) {
    if (!api) {
      notify('Abre la aplicación de escritorio para acceder a los archivos.');
      return;
    }
    notify('');
    api.open(kind).catch(e => notify(getError(e)));
  }

  async function openHistoryEntry(
    entry: FormatHistorySummary,
    kind: Exclude<OutputKind, 'proformas'>,
  ) {
    if (!api) {
      throw new Error('Abre la aplicación de escritorio para acceder a los archivos.');
    }
    await api.openHistory(entry.id, kind);
  }

  function selectCompany(company: Partner | undefined) {
    if (readyEntry || hasError) resetProcess();
    setSelected(company);
    notify('');
  }

  if (!active) return null;
  const locked = running || completing;

  return (
    <div
      className="fm"
      ref={root}
      onDragOver={e => e.preventDefault()}
      onDrop={e => e.preventDefault()}
    >
      <header className="fm-head">
        <h1 className="fm-title">
          <img src={formatIcon} alt="" draggable={false} />
          <span>Formato de Cotización</span>
        </h1>
        <label className="fm-search">
          <SearchIcon />
          <input
            type="search"
            aria-label="Buscar por empresa o RUC"
            placeholder="Buscar por empresa o RUC"
            disabled={locked}
            value={companyQuery}
            onKeyDown={event => {
              if (
                event.key === 'Enter' &&
                matchingCompanies.length === 1 &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                selectCompany(matchingCompanies[0]);
              }
            }}
            onChange={event => setCompanyQuery(event.target.value)}
          />
          {companyQuery && (
            <button
              type="button"
              className="fm-icon-btn"
              aria-label="Limpiar búsqueda de empresa"
              disabled={locked}
              onClick={() => setCompanyQuery('')}
            >
              <X size={15} />
            </button>
          )}
        </label>
      </header>

      <div className="fm-setup">
        <CompanyCarousel
          selected={selected}
          query={companyQuery}
          disabled={locked}
          onSelect={company => selectCompany(company === selected ? undefined : company)}
        />

        <FormatFiles
          original={original}
          pdf={pdf}
          disabled={locked}
          select={selectFile}
          remove={changeFile}
        />

        <FormatProcess
          rows={rows}
          progress={progress}
          running={running}
          completing={completing}
          hasError={hasError}
          readyEntry={readyEntry}
          canGenerate={!!pdf && !!api && !!selected}
          onGenerate={() => void generate()}
          onReset={resetAll}
          onOpen={openCurrent}
        />

        <FormatHistory
          entries={history}
          loading={historyLoading}
          disabled={locked}
          error={historyError}
          onRefresh={() => void loadHistory(false)}
          onSelect={entry => setInspectedEntry(entry)}
        />
      </div>

      {inspectedEntry && api && (
        <FormatHistoryModal
          key={inspectedEntry.id}
          entry={inspectedEntry}
          loadDetail={api.detail}
          onOpen={openHistoryEntry}
          onClose={() => setInspectedEntry(undefined)}
        />
      )}
    </div>
  );
}
