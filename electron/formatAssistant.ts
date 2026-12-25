import { termNames, type FormatCompletion, type FormatTerms } from '../src/formats';
import { generateGemini } from './quoteAssistant';

const headings: FormatTerms = {
  incluye: 'Arco Iris Maquiservicios EIRL proporcionará',
  aporta: 'El cliente proporcionará',
  consideraciones: 'Exclusiones',
  pago: 'Forma de pago',
  validez: 'Validez de la oferta',
  inicio: 'Inicio de obra',
  entrega: 'Tiempo de ejecución',
  cierre: 'Despedida y saludo final',
};

// Solo se usa el texto fijo que entrega el conversor local en «plantilla».
// Una misma plantilla se completa una vez por sesión y se reutiliza entre clientes.
let cached: { key: string; value: Promise<FormatCompletion> } | undefined;

function sameText(left: string, right: string) {
  const clean = (value: string) => value.replace(/\r/g, '').split('\n').map(line => line.trim()).filter(Boolean).join('\n');
  return clean(left) === clean(right);
}

export function completeTerms(template: FormatTerms): Promise<FormatCompletion> {
  if (!template || termNames.some(name => typeof template[name] !== 'string')) {
    return Promise.resolve({ source: 'local', fields: template });
  }
  const key = termNames.map(name => headings[name] + ':\n' + template[name]).join('\n\n');
  if (cached?.key === key) return cached.value;
  const value = structureTerms(key, template).catch((): FormatCompletion => {
    if (cached?.value === value) cached = undefined;
    return { source: 'local', fields: template };
  });
  cached = { key, value };
  return value;
}

async function structureTerms(text: string, template: FormatTerms): Promise<FormatCompletion> {
  const properties = Object.fromEntries(termNames.map(name => [name, {
    type: 'ARRAY', description: headings[name], items: { type: 'STRING' },
  }]));
  const candidate = await generateGemini({
    systemInstruction: { parts: [{ text:
      'Completa los ocho campos de la propuesta con el texto suministrado. ' +
      'Copia literalmente cada línea en un elemento de su lista, sin encabezados ni viñetas. ' +
      'Respeta el orden, los ceros iniciales, las tildes y la puntuación final. Incluye las dos líneas de cierre.'
    }] },
    contents: [{ role: 'user', parts: [{ text }] }],
    tools: [{ functionDeclarations: [{
      name: 'completar_condiciones',
      description: 'Separar las obligaciones, exclusiones, condiciones y despedida de la cotización.',
      parameters: { type: 'OBJECT', properties, required: termNames },
    }] }],
    toolConfig: { functionCallingConfig: { mode: 'ANY' } },
    generationConfig: { maxOutputTokens: 1800, thinkingConfig: { thinkingLevel: 'LOW' } },
  }, 30000);

  const parts = candidate?.content?.parts;
  const calls = Array.isArray(parts) ? parts.filter(p => p?.functionCall) : [];
  const call = calls[0]?.functionCall;
  if (!candidate || calls.length !== 1 || call.name !== 'completar_condiciones' ||
      Object.keys(call.args ?? {}).length !== termNames.length) throw new Error('Respuesta incompleta.');

  const fields = {} as FormatTerms;
  for (const name of termNames) {
    const lines: unknown = call.args[name];
    if (!Array.isArray(lines) || !lines.every(line => typeof line === 'string')) throw new Error('Campo inválido.');
    const value = lines.map(line => line.trim().replace(/^[-•–]\s+/, '')).join('\n');
    // No aceptar cambios de plazos, compromisos, orden ni contenido.
    if (!sameText(value, template[name])) throw new Error('El contenido difiere del modelo.');
    fields[name] = template[name];
  }
  return { source: 'gemini', fields };
}
