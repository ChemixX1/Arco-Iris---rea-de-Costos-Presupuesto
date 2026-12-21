import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { animate, type AnimationPlaybackControls } from 'framer-motion';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { formatCompanies, findFormatPartner } from '../../data/formatPartners';
import { normalize, type Partner } from '../../data/partners';
import { getCompanyLogo } from './companyLogos';
import '@fontsource/montserrat-alternates/latin-500.css';
import './companyCarousel.css';

interface Props {
  selected?: Partner;
  disabled: boolean;
  onSelect: (company: Partner) => void;
}

const CAROUSEL_EASE: [number, number, number, number] = [0.28, 0.08, 0.18, 1];

function initials(label: string) {
  const words = label.toUpperCase().match(/[\p{L}\d]+/gu) ?? [];
  const [first, second] = words.filter(word => !/^(DE|DEL|LA|LOS|EL|Y|EN)$/.test(word));
  return second ? first[0] + second[0] : (first || label).slice(0, 2);
}

const directory = formatCompanies.map(company => ({
  company,
  search: [normalize(company.name), normalize(company.label), company.ruc],
  logoUrl: getCompanyLogo(company.slug),
  monogram: initials(company.label),
}));

export function CompanyCarousel({ selected, disabled, onSelect }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const scrollAnim = useRef<AnimationPlaybackControls | null>(null);
  const scrollTarget = useRef<number | null>(null);
  const didMount = useRef(false);
  const previousTerm = useRef('');
  const [query, setQuery] = useState('');
  const term = normalize(query);
  const matches = useMemo(() => term
    ? directory.filter(({ search }) => search.some(value => value.includes(term)))
    : directory, [term]);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  function updateArrows() {
    const el = track.current;
    if (!el) return;
    setAtStart(el.scrollLeft < 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }

  function cancelScrollAnimation() {
    if (scrollAnim.current) {
      scrollAnim.current.stop();
      scrollAnim.current = null;
    }
    scrollTarget.current = null;
    const el = track.current;
    if (el) {
      el.style.scrollSnapType = '';
      el.style.scrollBehavior = '';
    }
  }

  function smoothScrollTo(targetLeft: number, duration = 0.72) {
    const el = track.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const clamped = Math.max(0, Math.min(maxScroll, targetLeft));

    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      Math.abs(clamped - el.scrollLeft) < 1 ||
      Math.abs(clamped - el.scrollLeft) > el.clientWidth * 2
    ) {
      cancelScrollAnimation();
      el.scrollLeft = clamped;
      updateArrows();
      return;
    }

    if (scrollAnim.current && scrollTarget.current !== null && Math.abs(scrollTarget.current - clamped) < 1) {
      return;
    }

    if (scrollAnim.current) {
      scrollAnim.current.stop();
      scrollAnim.current = null;
    }

    scrollTarget.current = clamped;
    el.style.scrollSnapType = 'none';
    el.style.scrollBehavior = 'auto';

    scrollAnim.current = animate(el.scrollLeft, clamped, {
      duration,
      ease: CAROUSEL_EASE,
      onUpdate: latest => {
        el.scrollLeft = latest;
        updateArrows();
      },
      onComplete: () => {
        scrollAnim.current = null;
        scrollTarget.current = null;
        el.style.scrollSnapType = '';
        el.style.scrollBehavior = '';
        el.scrollLeft = clamped;
        updateArrows();
      },
    });
  }

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let prevWidth = el.clientWidth;
    const resize = new ResizeObserver(() => {
      if (el.clientWidth === prevWidth) {
        updateArrows();
        return;
      }
      prevWidth = el.clientWidth;
      cancelScrollAnimation();
      const current = el.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (current) {
        const left = current.offsetLeft;
        const right = left + current.offsetWidth;
        if (left < el.scrollLeft - 1) el.scrollLeft = left;
        else if (right > el.scrollLeft + el.clientWidth + 1) el.scrollLeft = right - el.clientWidth;
      }
      updateArrows();
    });
    resize.observe(el);
    return () => {
      resize.disconnect();
      cancelScrollAnimation();
    };
  }, []);

  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const current = el.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    cancelScrollAnimation();
    if (term !== previousTerm.current) {
      previousTerm.current = term;
      el.scrollLeft = 0;
      if (term) {
        updateArrows();
        return;
      }
    }
    if (!didMount.current) {
      didMount.current = true;
      if (current) {
        const left = current.offsetLeft;
        const right = left + current.offsetWidth;
        if (left < el.scrollLeft - 1) el.scrollLeft = left;
        else if (right > el.scrollLeft + el.clientWidth + 1) el.scrollLeft = right - el.clientWidth;
      }
      updateArrows();
      return;
    }

    if (current) {
      const left = current.offsetLeft;
      const right = left + current.offsetWidth;
      if (left < el.scrollLeft - 1) smoothScrollTo(left, 0.56);
      else if (right > el.scrollLeft + el.clientWidth + 1) smoothScrollTo(right - el.clientWidth, 0.56);
      else updateArrows();
    } else {
      updateArrows();
    }
  }, [selected, term]);

  function advance(direction: number) {
    const el = track.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const base = scrollTarget.current ?? el.scrollLeft;
    const visible = parseFloat(getComputedStyle(el).getPropertyValue('--visible')) || 6;
    const colWidth = el.clientWidth / visible;
    const raw = base + direction * el.clientWidth;
    let target = colWidth > 0 ? Math.round(raw / colWidth) * colWidth : raw;
    if (target <= colWidth * 0.25) target = 0;
    else if (target >= maxScroll - colWidth * 0.25) target = maxScroll;
    smoothScrollTo(target, 0.72);
  }

  return (
    <fieldset className="fm-profiles" disabled={disabled} aria-label="Formato por empresa">
      <div className="fm-company-head">
        <h2>Empresa</h2>
        <span className="fm-company-count" role="status">
          {term ? `${matches.length} de ${directory.length}` : selected ? `${selected.label} · RUC ${selected.ruc}` : 'Opcional'}
        </span>
        <label className="fm-company-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" aria-label="Buscar empresa por nombre o RUC"
            placeholder="Buscar por nombre o RUC" value={query}
            onKeyDown={event => {
              if (event.key === 'Enter' && matches.length === 1 && !event.nativeEvent.isComposing) {
                event.preventDefault();
                onSelect(matches[0].company);
              }
            }}
            onChange={event => setQuery(event.target.value)} />
        </label>
      </div>
      <button type="button" className="fm-arrow" aria-label="Empresas anteriores" disabled={atStart} onClick={() => advance(-1)}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <div
        className="fm-logos"
        role="toolbar"
        aria-label="Elegir empresa"
        ref={track}
        onClick={event => {
          if (disabled || !(event.target instanceof Element)) return;
          const button = event.target.closest<HTMLButtonElement>('button');
          const company = button && findFormatPartner('', button.value);
          if (company) onSelect(company);
        }}
        onKeyDown={event => {
          const button = event.target;
          if (!(button instanceof HTMLButtonElement)) return;
          const next = event.key === 'ArrowRight' ? button.nextElementSibling
            : event.key === 'ArrowLeft' ? button.previousElementSibling
            : event.key === 'Home' ? event.currentTarget.firstElementChild
            : event.key === 'End' ? event.currentTarget.lastElementChild
            : null;
          if (next instanceof HTMLButtonElement) {
            event.preventDefault();
            cancelScrollAnimation();
            next.focus();
          }
        }}
        onScroll={updateArrows}
        onWheel={() => { if (scrollAnim.current) cancelScrollAnimation(); }}
        onPointerDown={() => { if (scrollAnim.current) cancelScrollAnimation(); }}
      >
        <CompanyOptions matches={matches} selected={selected} />
      </div>
      <button type="button" className="fm-arrow" aria-label="Empresas siguientes" disabled={atEnd} onClick={() => advance(1)}>
        <ChevronRight aria-hidden="true" />
      </button>
    </fieldset>
  );
}

// Evita reconstruir todo el directorio al editar los campos del documento.
const CompanyOptions = memo(function CompanyOptions({ matches, selected }: {
  matches: typeof directory;
  selected?: Partner;
}) {
  const [focused, setFocused] = useState('');
  if (!matches.length) return <p role="status" className="fm-no-companies">No se encontraron empresas.</p>;
  const tabStop = matches.find(({ company }) => company.ruc === focused)
    ?? matches.find(({ company }) => company.ruc === selected?.ruc)
    ?? matches[0];

  return matches.map((entry, index) => {
    const { company, logoUrl, monogram } = entry;
    const isSelected = company.ruc === selected?.ruc;
    const description = `${company.name} · RUC ${company.ruc}`;
    return (
      <button
        key={company.ruc}
        value={company.ruc}
        type="button"
        title={description}
        aria-label={`${company.label} · ${description}`}
        aria-pressed={isSelected}
        tabIndex={entry === tabStop ? 0 : -1}
        onFocus={() => setFocused(company.ruc)}
        onBlur={() => setFocused('')}
      >
        <span className="fm-logo-slot" aria-hidden="true">
          {logoUrl ? (
            <span className="fm-company-logo" data-company={company.slug}>
              <img src={logoUrl} alt="" width={124} height={124} loading={index < 10 ? 'eager' : 'lazy'}
                decoding="async" draggable={false} />
            </span>
          ) : (
            <span className="fm-company-logo fm-monogram" data-tone={Number(company.ruc.slice(-2)) % 5}>
              {monogram}
            </span>
          )}
          {isSelected && (
            <svg className="fm-logo-ring" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="47.9" fill="none" stroke="currentColor"
                strokeWidth="2.05" strokeLinecap="round" pathLength="100" />
            </svg>
          )}
        </span>
        <span className="fm-company-label">{company.label}</span>
      </button>
    );
  });
});
