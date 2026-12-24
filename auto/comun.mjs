// Lo que comparten revisar.mjs y montar.mjs: leer y guardar los datos.
import { readFileSync, writeFileSync } from 'node:fs';

export const RAIZ = process.env.RANKING_RAIZ || new URL('..', import.meta.url).pathname;
export const leer = nombre => JSON.parse(readFileSync(`${RAIZ}/datos/${nombre}.json`, 'utf8'));

// Las listas se guardan con una ficha por línea, para que en GitHub se vea qué cambió.
export function guardar(nombre, datos) {
  const texto = Array.isArray(datos)
    ? '[\n' + datos.map(x => JSON.stringify(x)).join(',\n') + '\n]\n'
    : JSON.stringify(datos, null, 1) + '\n';
  writeFileSync(`${RAIZ}/datos/${nombre}.json`, texto);
}

export const hoyEnMadrid = (ahora = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(ahora);

export const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
