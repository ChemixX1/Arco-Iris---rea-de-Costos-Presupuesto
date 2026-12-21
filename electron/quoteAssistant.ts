import { app, safeStorage } from 'electron';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { AssistantTurn } from '../src/quotes';

const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent';
const instructions = `Eres el asistente de Cotizaciones de Arco Iris. Responde en español claro y breve, en texto plano.
Ayuda con presupuestos, partidas, cantidades, precios unitarios, gastos generales, utilidad y preparación de archivos.
Para calcular, muestra las operaciones y pregunta por datos o unidades que falten. No inventes tasas, precios ni resultados.
En la aplicación se puede crear una cotización o completar una existente, cargar PDF o Excel, pulsar su nombre para verlo y preparar el envío.
Solo recibes el texto del chat. No puedes ver archivos ni consultar, cambiar o enviar datos al ERP. No pidas credenciales ni información confidencial.`;

async function getKey() {
  const env = process.env.GEMINI_API_KEY?.trim();
  if (env) return env;
  try {
    const encrypted = await readFile(path.join(app.getPath('userData'), 'gemini.bin'));
    return safeStorage.decryptString(encrypted);
  } catch {
    throw new Error('Configura la clave de Gemini en este equipo.');
  }
}

let busy = false;

export async function askAssistant(turns: AssistantTurn[]): Promise<string> {
  if (busy) throw new Error('Espera a que termine la consulta.');
  if (!Array.isArray(turns) || turns.length > 9 || turns.length % 2 !== 1 ||
    !turns.every((turn, i) => turn?.role === (i % 2 ? 'model' : 'user') &&
      typeof turn.text === 'string' && turn.text.trim() && turn.text.length <= (i % 2 ? 12000 : 2000))) {
    throw new Error('Revisa el mensaje.');
  }
  busy = true;
  try {
    const key = await getKey();
    const response = await fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: turns.map(({ role, text }) => ({ role, parts: [{ text }] })),
        generationConfig: { maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: 'LOW' } },
      }),
    }).catch(() => { throw new Error('No se pudo conectar con Gemini. Revisa tu conexión.'); });
    if (response.status === 429) throw new Error('Se alcanzó el límite de Gemini. Inténtalo más tarde.');
    if ([400, 401, 403].includes(response.status)) throw new Error('Gemini rechazó la consulta. Revisa la clave y sus permisos.');
    if (!response.ok) throw new Error('Gemini no está disponible en este momento.');
    const result = await response.json().catch(() => null);
    const parts: { text?: string; thought?: boolean }[] = result?.candidates?.[0]?.content?.parts ?? [];
    const answer = parts.filter(part => !part.thought).map(part => part.text).join('').trim();
    if (!answer) throw new Error('Gemini no devolvió una respuesta. Prueba con otra pregunta.');
    return answer;
  } finally {
    busy = false;
  }
}
