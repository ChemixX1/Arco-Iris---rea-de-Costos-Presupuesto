export interface Partner {
  slug: string;
  name: string;
  label: string;
  ruc: string;
  address?: string;
  role?: 'Proveedor' | 'Ambos' | 'Cliente';
}

// Los socios compartidos son una lista parcial. No se copian datos personales de contacto.
const directory: [string, string, string, string, ('Ambos' | 'Proveedor')?][] = [
  ['20100359619', 'gratry', 'Gratry', 'GRATRY PERU S.A.', 'Ambos'],
  ['20603125135', 'maq-center', 'Maq-Center', 'MAQ-CENTER SERVICE PERU S.A.C.', 'Ambos'],
  ['20100073723', 'cppq', 'CPPQ', 'CPPQ S.A.'],
  ['20102167296', 'codiza', 'Codiza', 'CODIZA S.A.'],
  ['20544751108', 'tesin-peru', 'Tesin Perú', 'TESIN PERU S.A.C.'],
  ['20506591431', 'mechanical-world', 'Mechanical World', 'MECHANICAL WORLD S.A.C.'],
  ['20601341256', 'monicolor', 'Monicolor', 'DISTRIBUIDORA MONICOLOR S.A.C.'],
  ['20538637280', 'la-economica', 'La Económica', 'INVERSIONES LA ECONOMICA A & E S.A.C.'],
  ['20516863146', 'plasticos-janpax', 'Plásticos Janpax', 'PLASTICOS JANPAX E.I.R.L.'],
  ['20524878209', 'grupo-peredas', 'Grupo Pereda’s', "GRUPO PEREDA'S S.A.C."],
  ['20537321190', 'dimerc-peru', 'Dimerc Perú', 'DIMERC PERU S.A.C.'],
  ['20603633441', 'life-equipos', 'Life Equipos', 'LIFE EQUIPOS INDUSTRIALES S.A.C.'],
  ['20451653611', 'seguridad-industrial-el-sol', 'Seguridad El Sol', 'SEGURIDAD INDUSTRIAL & AFINES EL SOL E.I.R.L'],
  ['20380289360', 'mixercon', 'Mixercon', 'MIXERCON S.A'],
  ['20254053822', 'prodac', 'Prodac', 'PRODAC SA'],
  ['20548175501', 'grouperu', 'Grouperu', 'GROUPERU S.A.C.'],
  ['20510027508', 'cerrigan', 'Cerrigan', 'CERRIGAN S.R.L.'],
  ['20601847486', 'corporacion-texas', 'Corporación Texas', 'CORPORACION TEXAS S.R.L.'],
  ['20503151694', 'aceros-paredes', 'Aceros Paredes', 'ACEROS PAREDES E.I.R.L.'],
  ['20602117139', 'linalta-colors', 'Linalta Color’s', 'LINALTA COLOR´S E.I.R.L.'],
  ['20601607167', 'filmarg', 'Filmarg', 'FILMARG S.A.C.'],
  ['20544552083', 'lins-brenton', 'Lins Brenton', 'LINS BRENTON S.A.C.', 'Ambos'],
  ['20392484681', 'comercial-cm-hnos', 'Comercial CM Hnos', 'COMERCIAL CM HNOS S.A.C.'],
  ['20601353173', 'industrias-k-c', 'Industrias K & C', 'INDUSTRIAS K & C S.A.C.'],
  ['20515773887', 'guibal', 'Guibal', 'GUIBAL E.I.R.L'],
  ['10096398005', 'florencia-torres-de-sanchez', 'Florencia Torres', 'FLORENCIA TORRES DE SANCHEZ'],
  ['10414002981', 'zamora-quilca-medardo-cleofe', 'Medardo Zamora', 'ZAMORA QUILCA MEDARDO CLEOFE'],
  ['10068977369', 'flores-contreras-artemio', 'Artemio Flores', 'FLORES CONTRERAS ARTEMIO MESIAS'],
  ['10322833810', 'quinones-montalvo-virgilio-santos', 'Virgilio Quiñones', 'QUIÑONES MONTALVO VIRGILIO SANTOS'],
  ['10102933791', 'yupanqui-rojas-marcelo-silvano', 'Marcelo Yupanqui', 'YUPANQUI ROJAS MARCELO SILVANO'],
];

export const partners: Partner[] = directory.map(([ruc, slug, label, name, role]) => ({
  slug,
  ruc,
  label,
  name,
  role: role ?? 'Proveedor',
}));

export const gloria: Partner = {
  slug: 'gloria',
  name: 'LECHE GLORIA SOCIEDAD ANONIMA - GLORIA S.A.',
  label: 'Gloria',
  ruc: '20100190797',
  role: 'Cliente',
};

const kallpa: Partner = {
  slug: 'kallpa',
  label: 'Kallpa',
  name: 'KALLPA GENERACION S.A.',
  ruc: '20538810682',
  address: 'CALLE LAS PALMERAS N° 435, PISO 7, URB. EL ROSARIO, SAN ISIDRO - LIMA',
  role: 'Cliente',
};

const peruana: Partner = {
  slug: 'peruana-de-moldeados',
  name: 'PERUANA DE MOLDEADOS S.A.C.',
  label: 'Pamolsa',
  ruc: '20100166659',
  role: 'Cliente',
};

export const companies: Partner[] = [
  gloria,
  kallpa,
  peruana,
  ...partners,
];

export const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}|[^a-z0-9]/giu, '').toUpperCase();
export const isGloria = (name: string) => /\bGLORIA\b/i.test(name);
export const findPartner = (name: string) => {
  if (isGloria(name)) return gloria;
  return companies.find(p => normalize(p.name) === normalize(name) || normalize(p.label) === normalize(name));
};
