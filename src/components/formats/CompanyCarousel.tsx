import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, type AnimationPlaybackControls } from 'framer-motion';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { companies, normalize, type Partner } from '../../data/partners';
import { getCompanyLogo } from './companyLogos';

interface Props {
  selected?: Partner;
  disabled: boolean;
  onSelect: (company: Partner) => void;
}

const CAROUSEL_EASE: [number, number, number, number] = [0.28, 0.08, 0.18, 1];

export function CompanyCarousel({ selected, disabled, onSelect }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const scrollAnim = useRef<AnimationPlaybackControls | null>(null);
  const scrollTarget = useRef<number | null>(null);
  const didMount = useRef(false);
  const previousTerm = useRef('');
  const [query, setQuery] = useState('');
  const term = normalize(query);
  const matches = term ? companies.filter(company =>
    [company.name, company.label, company.ruc].some(value => normalize(value).includes(term))
  ) : companies;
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
      Math.abs(clamped - el.scrollLeft) < 1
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
        <h2>Empresas</h2>
        <label className="fm-company-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Buscar empresa por nombre o RUC"
            placeholder="Buscar empresa o RUC" value={query}
            onChange={event => setQuery(event.target.value)} />
        </label>
      </div>
      <button type="button" className="fm-arrow" aria-label="Empresas anteriores" disabled={atStart} onClick={() => advance(-1)}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <div
        className="fm-logos"
        ref={track}
        onScroll={updateArrows}
        onWheel={() => { if (scrollAnim.current) cancelScrollAnimation(); }}
        onPointerDown={() => { if (scrollAnim.current) cancelScrollAnimation(); }}
      >
        {matches.length === 0 && <p role="status" className="fm-no-companies">No se encontraron empresas.</p>}
        {matches.map((company, index) => {
          const logoUrl = getCompanyLogo(company.slug);
          const isSelected = company === selected;
          return (
            <button
              key={company.slug}
              type="button"
              title={company.name}
              aria-pressed={isSelected}
              onClick={() => onSelect(company)}
            >
              <span className="fm-logo-slot">
                <span className="fm-company-logo">
                  {logoUrl && (
                    <img
                      src={logoUrl}
                      alt={company.label}
                      width={124}
                      height={124}
                      loading={index < 10 ? 'eager' : 'lazy'}
                      decoding="async"
                      draggable={false}
                    />
                  )}
                </span>
                {isSelected && (
                  <svg className="fm-logo-ring" viewBox="0 0 100 100" aria-hidden="true">
                    <circle
                      cx="50"
                      cy="50"
                      r="47.9"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.05"
                      strokeLinecap="round"
                      pathLength="100"
                    />
                  </svg>
                )}
              </span>
              <span className="fm-company-label">{company.label}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className="fm-arrow" aria-label="Empresas siguientes" disabled={atEnd} onClick={() => advance(1)}>
        <ChevronRight aria-hidden="true" />
      </button>
    </fieldset>
  );
}
