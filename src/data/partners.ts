export interface Partner {
  name: string;
  label: string;
  ruc: string;
  address?: string;
  role?: 'Proveedor' | 'Ambos';
}

// Los socios compartidos son una lista parcial. No se copian datos personales de contacto.
const directory: [string, string, string, 'Ambos'?][] = [
  ['20100359619', 'Gratry', 'GRATRY PERU S.A.', 'Ambos'],
  ['20538637280', 'La Económica', 'INVERSIONES LA ECONOMICA A & E S.A.C.'],
  ['20601341256', 'Monicolor', 'DISTRIBUIDORA MONICOLOR S.A.C.'],
  ['20506591431', 'Mechanical World', 'MECHANICAL WORLD S.A.C.'],
  ['20102167296', 'Codiza', 'CODIZA S.A.'],
  ['20510027508', 'Cerrigan', 'CERRIGAN S.R.L.'],
  ['20516863146', 'Plásticos Janpax', 'PLASTICOS JANPAX E.I.R.L.'],
  ['20100073723', 'CPPQ', 'CPPQ S.A.'],
  ['20524878209', 'Grupo Pereda’s', "GRUPO PEREDA'S S.A.C."],
  ['20544751108', 'Tesin Perú', 'TESIN PERU S.A.C.'],
  ['10096398005', 'Florencia Torres de Sanchez', 'FLORENCIA TORRES DE SANCHEZ'],
  ['20601847486', 'Corporación Texas', 'CORPORACION TEXAS S.R.L.'],
  ['20602117139', 'Linalta Color’s', 'LINALTA COLOR´S E.I.R.L.'],
  ['10414002981', 'Zamora Quilca Medardo Cleofe', 'ZAMORA QUILCA MEDARDO CLEOFE'],
  ['20451653611', 'Seguridad Industrial El Sol', 'SEGURIDAD INDUSTRIAL & AFINES EL SOL E.I.R.L'],
  ['20603633441', 'Life Equipos', 'LIFE EQUIPOS INDUSTRIALES S.A.C.'],
  ['20515773887', 'Guibal', 'GUIBAL E.I.R.L'],
  ['10068977369', 'Flores Contreras Artemio', 'FLORES CONTRERAS ARTEMIO MESIAS'],
  ['20380289360', 'Mixercon', 'MIXERCON S.A'],
  ['10322833810', 'Quiñones Montalvo Virgilio Santos', 'QUIÑONES MONTALVO VIRGILIO SANTOS'],
  ['20537321190', 'Dimerc Perú', 'DIMERC PERU S.A.C.'],
  ['20392484681', 'Comercial CM Hnos', 'COMERCIAL CM HNOS S.A.C.'],
  ['20254053822', 'Prodac', 'PRODAC SA'],
  ['20548175501', 'Grouperu', 'GROUPERU S.A.C.'],
  ['20601353173', 'Industrias K & C', 'INDUSTRIAS K & C S.A.C.'],
  ['20544552083', 'Lins Brenton', 'LINS BRENTON S.A.C.', 'Ambos'],
  ['10102933791', 'Yupanqui Rojas Marcelo Silvano', 'YUPANQUI ROJAS MARCELO SILVANO'],
  ['20503151694', 'Aceros Paredes', 'ACEROS PAREDES E.I.R.L.'],
  ['20603125135', 'Maq-Center', 'MAQ-CENTER SERVICE PERU S.A.C.', 'Ambos'],
  ['20601607167', 'Filmarg', 'FILMARG S.A.C.'],
];

export const partners: Partner[] = directory.map(([ruc, label, name, role]) => ({ ruc, label, name, role: role ?? 'Proveedor' }));

export const gloria: Partner = { name: 'Gloria', label: 'Gloria', ruc: '' };
const peruana: Partner = { name: 'PERUANA DE MOLDEADOS S.A.C.', label: 'Peruana de Moldeados', ruc: '' };
const kallpa: Partner = {
  label: 'Kallpa',
  name: 'KALLPA GENERACION S.A.', ruc: '20538810682',
  address: 'CALLE LAS PALMERAS N° 435, PISO 7, URB. EL ROSARIO, SAN ISIDRO - LIMA',
};

const featured = ['20100359619', '20603125135'];
export const companies = [
  gloria, kallpa, peruana,
  ...partners.filter(p => featured.includes(p.ruc)),
  ...partners.filter(p => !featured.includes(p.ruc)),
];

export const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}|[^a-z0-9]/giu, '').toUpperCase();
export const isGloria = (name: string) => /\bGLORIA\b/i.test(name);
export const findPartner = (name: string) => companies.find(p => normalize(p.name) === normalize(name));
