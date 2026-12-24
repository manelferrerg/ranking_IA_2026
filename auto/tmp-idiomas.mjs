// Temporal: busca en la App Store las apps de los productos en los que no se ha detectado el español.
import { leer } from './comun.mjs';
const espera = ms => new Promise(ok => setTimeout(ok, ms));
const pedir = async url => { for (let i = 0; i < 4; i++) { try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.json(); } catch {} await espera(8000); } return { results: [] }; };
const e = leer('estado').espanol;
for (const pais of ['us', 'es', 'in', 'gb']) { const r = await pedir(`https://itunes.apple.com/lookup?id=1620499741&country=${pais}`); console.log('YOUCUT', pais, r.results.map(x => [x.trackName, x.sellerName, x.trackViewUrl].join(' | ')).join() || 'no está'); await espera(3000); }
for (const p of leer('productos').filter(p => !p.cerrado && !e[p.id])) {
  const r = await pedir(`https://itunes.apple.com/search?${new URLSearchParams({ term: p.name.replace(/\s*\(.*/, ''), entity: 'software', country: 'es', limit: '6' })}`);
  console.log(`APP ${p.id} [${p.maker}]` + r.results.map(x => `\n   ${x.trackId} | ${x.trackName.slice(0, 50)} | ${x.sellerName} | ${x.languageCodesISO2A.includes('ES') ? 'ES' : x.languageCodesISO2A.slice(0, 6).join(',')}`).join(''));
  await espera(3100);
}
process.exit(0);
