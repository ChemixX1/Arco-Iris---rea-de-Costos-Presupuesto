import { useId } from 'react';

export function FileArt({ pdf, small = false }: { pdf: boolean; small?: boolean }) {
  const id = useId();
  const ink = pdf ? '#ee4136' : '#118554';
  const shade = pdf ? '#c52426' : '#07633c';
  const paper = pdf ? '#ffe0da' : '#c4efdb';

  return (
    <svg aria-hidden="true" viewBox="0 0 120 110" className={small ? 'qt-mini' : 'qt-art'}>
      <defs>
        <linearGradient id={id + 'page'} x1=".25" x2=".85" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor={paper} />
        </linearGradient>
        <linearGradient id={id + 'label'} x1="0" y1="0" x2=".9" y2="1">
          <stop stopColor={ink} />
          <stop offset="1" stopColor={shade} />
        </linearGradient>
      </defs>
      {!small && (
        <g fill={ink}>
          <rect x="30" y="15" width="64" height="82" rx="9" transform="rotate(13 62 56)" opacity=".18" />
          <rect x="27" y="14" width="63" height="82" rx="9" transform="rotate(-11 58 55)" opacity=".26" />
        </g>
      )}
      <g transform={small ? 'translate(-6 -6) scale(1.1)' : undefined}>
        <path d="M40 10h29l22 22v56a9 9 0 0 1-9 9H40a9 9 0 0 1-9-9V19a9 9 0 0 1 9-9Z"
          fill={`url(#${id}page)`} stroke={ink} strokeOpacity=".42" strokeWidth={small ? 3 : 1} />
        <path d="M69 10v15a7 7 0 0 0 7 7h15Z" fill={ink} opacity=".78" />
        <path d="M70 28c2 5 4 6 9 6h12v14Z" fill={shade} opacity=".12" />
        {pdf ? (
          <>
            <path d="M42 39h23M42 46h37M42 53h31" fill="none" stroke={ink} strokeOpacity=".55"
              strokeLinecap="round" strokeWidth="3" />
            <rect x="18" y="62" width="61" height="26" rx="6" fill={shade} opacity=".18" />
            <rect x="16" y="59" width="61" height="26" rx="6" fill={`url(#${id}label)`} />
            <text x="46.5" y="78.5" fontFamily="Outfit" fontSize="19" fontWeight="800" letterSpacing="1" fill="white" textAnchor="middle">PDF</text>
          </>
        ) : (
          <>
            <rect x="43" y="37" width="38" height="43" rx="3" fill={ink} opacity=".72" />
            <path d="M43 48h38M43 59h38M43 70h38M55 37v43M68 37v43" stroke="white" strokeWidth="2" />
            <rect x="21" y="48" width="41" height="41" rx="7" fill={shade} opacity=".22" />
            <rect x="18" y="45" width="41" height="41" rx="7" fill={`url(#${id}label)`} />
            <path d="M28 54h6.5l4.5 8 4.5-8h6l-7.4 11L50 77h-6.5l-4.8-8.5L33.8 77h-6.2l7.9-12Z" fill="white" />
          </>
        )}
      </g>
    </svg>
  );
}
