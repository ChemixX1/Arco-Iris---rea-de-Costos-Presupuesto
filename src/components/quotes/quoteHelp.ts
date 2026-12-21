import { useEffect, useState } from 'react';
import { isExcel, type QuoteStage } from '../../quotes';

type Step = 'parameters' | 'analyze' | QuoteStage;
const steps: Record<Step, [string, string]> = {
  parameters: ['Parámetros', 'Comprueba los campos indicados y vuelve a preparar el envío.'],
  analyze: ['Análisis', 'Comprueba que el documento siga disponible en tu equipo. Vuelve a seleccionarlo.'],
  read: ['Lectura', 'Abre la vista previa y comprueba que se lean los encabezados y las partidas. Si el archivo está dañado, vuelve a exportarlo.'],
  structure: ['Estructura', 'Revisa los encabezados de las partidas y comprueba que cada concepto tenga cantidad, unidad y precio unitario.'],
  validate: ['Validación', 'Compara cantidad por precio unitario con el parcial de cada partida. Revisa los redondeos y los totales.'],
  erp: ['Preparación del envío', 'Comprueba el acceso al ERP y verifica que la cotización de destino corresponda al cliente.'],
  send: ['Envío', 'Antes de reintentar, actualiza el historial y comprueba en el ERP si la cotización ya se registró para evitar duplicados.'],
};

// Solo las categorías y recomendaciones predefinidas salen del equipo.
// Los errores originales pueden contener rutas, importes o datos del cliente.
const cases: [RegExp, string, string][] = [
  [/envío al ERP no está disponible/i, 'Envío no disponible',
    'Puedes revisar el documento en este equipo. Consulta con soporte antes de volver a preparar el envío.'],
  [/instalación|dependencias de Python/i, 'Instalación incompleta',
    'Pide a soporte que compruebe la instalación de Cotizaciones y sus dependencias de Python.'],
  [/código ERP|código de la ficha|ficha única para ese código/i, 'Código ERP inválido',
    'Escribe de uno a seis dígitos o el código completo, por ejemplo CS-001-000123.'],
  [/gastos generales y utilidad|porcentaje/i, 'Porcentaje incorrecto',
    'Revisa los porcentajes. Usa números del 0 al 100 sin el símbolo % y con hasta cuatro decimales.'],
  [/ya hay un archivo/i, 'Archivo duplicado',
    'Quita con la X la versión anterior antes de seleccionar la corregida.'],
  [/selecciona archivos PDF|selecciona un libro/i, 'Formato de archivo incorrecto',
    'Usa Cargar PDF para documentos PDF y Cargar Excel para libros de cálculo. Elige el archivo original, no una copia temporal.'],
  [/RUC|cliente sin coincidencia/i, 'Identificación del cliente',
    'Verifica que el RUC tenga 11 dígitos y coincida con un único cliente en el ERP.'],
  [/catálogo de unidades|unidad global activa/i, 'Unidad de medida del ERP',
    'Comprueba que el catálogo tenga una unidad global activa. Si una partida anterior usa una unidad retirada, revisa su reemplazo antes de completar.'],
  [/dólares|moneda/i, 'Moneda del presupuesto',
    'En Completar, elige la moneda del archivo. Si los precios están en dólares, indica el tipo de cambio en soles por dólar.'],
  [/dos valores distintos para fecha|distinguir la fecha del formato/i, 'Fecha de la cotización',
    'Comprueba cuál es la fecha de emisión. La fecha de revisión del formato se identifica por el membrete.'],
  [/columnas repetidas|encabezados|no se encontró una tabla/i, 'Encabezados de partidas',
    'Revisa que cada columna de las partidas tenga un único encabezado y elimina duplicados en una copia del documento.'],
  [/fórmula sin resultado|contiene el error/i, 'Fórmula de Excel sin resultado válido',
    'Revisa la fórmula de la celda indicada, recalcula el libro en Excel y guárdalo antes de volver a cargarlo.'],
  [/libro no es válido|cifrado|guarda el archivo como/i, 'Formato del libro',
    'Comprueba que puedes abrir el libro en Excel y guarda una copia compatible en formato .xlsx o .xlsm.'],
  [/otra tabla de partidas|datos adicionales después del total/i, 'Varias tablas o datos fuera de las partidas',
    'Prepara una copia con una sola tabla de partidas por hoja y deja el total al final.'],
  [/partida incompleta|no se encontraron partidas|faltan datos de/i, 'Partidas incompletas', steps.structure[1]],
  [/diferencias entre los importes|importes no cuadran|descuadre|totales|subtotal no coincide/i, 'Diferencia de importes', steps.validate[1]],
  [/red de la empresa|acceso al ERP|ERP rechazó|ERP respondió/i, 'Conexión con el ERP',
    'Comprueba la red de la empresa y actualiza el historial para verificar el acceso antes de preparar otra vez.'],
  [/sin confirmar|pendiente de verificar|antes de reintentar|confirmar el envío/i, 'Envío pendiente de verificación', steps.send[1]],
  [/hoja|pestaña/i, 'Hoja de Excel',
    'Verifica el nombre de la hoja que contiene las partidas y que sea visible en el libro.'],
  [/celda|cantidad|precio unitario|valor inválido/i, 'Datos numéricos o formato',
    'Revisa la fila indicada. Las cantidades y los precios deben ser numéricos, sin unidades ni símbolos de moneda dentro del valor.'],
];

function describe(step: Step, error: string, file?: File) {
  const [stage, fallback] = steps[step];
  const match = cases.find(([pattern]) => pattern.test(error));
  const format = file ? (isExcel(file.name) ? 'Excel' : 'PDF') : '';
  const cause = match?.[1] ?? 'Causa sin confirmar';
  const tip = step === 'send' ? fallback : match?.[2] ?? fallback;
  const question = [
    `Falló la etapa «${stage}» de Cotizaciones${format ? ' con un ' + format : ''}. ${cause}.`,
    `Orientación de la aplicación: ${tip}`,
    'Explica cómo corregirlo en dos frases breves y concretas, sin inventar datos ni asumir que el envío se completó.',
  ].join(' ');
  return { tip, question };
}

export function useQuoteHelp(step: Step, error?: string, file?: File) {
  const issue = error ? describe(step, error, file) : null;
  // Solo se pide orientación si el problema sigue presente después de intentar la reparación.
  // Un envío incierto siempre muestra la indicación local de verificar antes de reintentar.
  const question = step === 'send' || /sin confirmar|pendiente de verificar|antes de reintentar/i.test(error ?? '')
    ? undefined : issue?.question;
  const [result, setResult] = useState<{ question: string; answer?: string }>();

  useEffect(() => {
    const api = window.electronAPI?.quotes;
    if (!question) {
      if (result) setResult(undefined);
      return;
    }
    if (!api?.ask || result?.question === question) return;
    let current = true;
    // Descarta fallos que se resolvieron inmediatamente al corregir o reintentar.
    const timer = window.setTimeout(async () => {
      try {
        const answer = await api.ask([{ role: 'user', text: question }]);
        if (current) setResult({ question, answer: answer.text });
      } catch {
        if (current) setResult({ question });
      }
    }, 250);
    return () => { current = false; window.clearTimeout(timer); };
  }, [question, result]);

  if (!issue) return null;
  const response = result?.question === question ? result : undefined;
  return {
    ...issue,
    text: response?.answer || issue.tip,
    pending: !!question && !response && !!window.electronAPI?.quotes.ask,
    generated: !!response?.answer,
  };
}

export type QuoteHelp = ReturnType<typeof useQuoteHelp>;
