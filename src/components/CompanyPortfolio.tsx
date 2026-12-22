import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { companies, normalize } from '../data/partners';
import { getCompanyLogo } from './formats/companyLogos';
import type { Report } from './homeMetrics';
import './companyPortfolio.css';

type Company = { id: string; name: string; label: string; ruc?: string; slug?: string };

// Las empresas del directorio siguen visibles aunque no hayan cotizado este mes.
const directory = companies.map(c => ({ ...c, id: c.ruc }));
const aliases = new Map(directory.flatMap(c =>
  [c.name, c.label, c.ruc].map(value => [normalize(value), c] as const)
));

export function buildPortfolio(rows: Report[]) {
  const entries = new Map<string, Company>(directory.map(c => [c.id, c]));
  const ids = new Map<Report, string>();
  for (const row of rows) {
    const name = row.client.trim();
    const key = normalize(name);
    if (!key) continue;
    const partner = aliases.get(row.clientKey ?? '') ?? aliases.get(key);
    const id = partner?.id ?? 'report:' + (row.clientKey || key);
    if (!entries.has(id)) entries.set(id, { id, name, label: name });
    ids.set(row, id);
  }
  return {
    entries: [...entries.values()].sort((a, b) => a.label.localeCompare(b.label, 'es')),
    ids,
  };
}

type Props = {
  entries: Company[];
  select: (company: Company) => void;
  close: () => void;
};

export function CompanyPortfolio({ entries, select, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const term = normalize(query);
  const matches = entries.filter(c => !term ||
    [c.label, c.name, c.ruc ?? ''].some(value => normalize(value).includes(term)));
  useEffect(() => { dialog.current?.showModal(); }, []);

  return (
    <dialog className="hm-dialog hm-portfolio" aria-label="Cartera de clientes" ref={dialog} onClose={close}>
      <div className="hm-row hm-portfolio-header">
        <h2>Cartera de clientes <span aria-live="polite">{matches.length}</span></h2>
        <label className="hm-portfolio-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" aria-label="Buscar empresa" placeholder="Buscar por nombre o RUC"
            value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <button aria-label="Cerrar cartera" onClick={() => dialog.current?.close()}><X size={19} /></button>
      </div>
      <div className="hm-portfolio-grid light-scroll">
        {matches.map(company => {
          const logo = company.slug && getCompanyLogo(company.slug);
          return (
            <button key={company.id} onClick={() => select(company)} aria-haspopup="dialog"
              title={[company.name, company.ruc].filter(Boolean).join(' · ')}>
              <span className="hm-portfolio-logo" aria-hidden="true">
                {logo ? <img src={logo} alt="" draggable={false} /> : company.label.slice(0, 2).toUpperCase()}
              </span>
              <span>{company.label}</span>
            </button>
          );
        })}
        {!matches.length && <p className="hm-empty">No se encontraron empresas.</p>}
      </div>
    </dialog>
  );
}
