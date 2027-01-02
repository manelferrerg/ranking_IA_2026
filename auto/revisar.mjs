// Revisión diaria. La ejecuta GitHub cada noche (ver .github/workflows/actualizar.yml).
//  1. Enlaces: avisa de los que llevan 3 días caídos y de los que empiezan a llevar a otra web.
//  2. Chats sin interfaz propia: mira cuáles siguen en HuggingChat, cuáles son gratis en
//     OpenRouter y qué modelos nuevos han aparecido.
//  3. Clasificación de Arena: guarda los 10 primeros de cada categoría.
// No toca nunca las notas ni las posiciones del ranking.
// Si una fuente falla o llega incompleta, deja los datos anteriores de esa parte.
import { leer, guardar, hoyEnMadrid, diasEntre } from './comun.mjs';

const HOY = hoyEnMadrid();
const DIAS_PARA_AVISAR = 3;
const DIAS_COMO_NUEVO = 45;
const NAVEGADOR = {
  'User-Agent': 'Mozilla/5.0 (compatible; revision-de-enlaces/1.0)',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.5',
};
// Organizaciones con chat propio en el ranking o que solo publican copias de modelos ajenos.
const CON_CHAT_PROPIO = new Set(['qwen', 'deepseek-ai', 'zai-org', 'moonshotai', 'minimaxai', 'minimax',
  'deepseek', 'z-ai', 'meta-llama', 'unsloth', 'openrouter', 'stealth', 'cognitivecomputations']);

const productos = leer('productos');
const chats = leer('chats');
const enEspera = leer('chats-en-espera');
const novedades = leer('novedades');
const clasificaciones = leer('clasificaciones');
const estado = leer('estado');
const resumen = [];

const anunciar = (tipo, titulo, texto, enlace = null, producto = null) => {
  if (novedades.some(n => n.titulo === titulo && diasEntre(n.fecha, HOY) < 30)) return;
  novedades.unshift({ fecha: HOY, tipo, titulo, texto, enlace, producto, auto: true });
};

async function pedirJSON(url) {
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(url, { headers: NAVEGADOR, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (intento === 3) throw new Error(`${url}: ${e.message}`);
      await new Promise(ok => setTimeout(ok, 5000 * intento));
    }
  }
}

async function enTandas(lista, tamano, tarea) {
  const cola = [...lista];
  await Promise.all(Array.from({ length: tamano }, async () => {
    while (cola.length) await tarea(cola.shift());
  }));
}

/* ---------- 1. Enlaces ---------- */

const dominio = url => {
  const partes = new URL(url).hostname.split('.');
  const doble = /^(co|com|org|net|gov|ac)$/.test(partes.at(-2)) && partes.at(-1).length === 2;
  return partes.slice(doble ? -3 : -2).join('.');
};

const FALLOS_DE_RED = /ENOTFOUND|ECONNREFUSED|CERT_HAS_EXPIRED/;

// «mal»: la página no existe o el servidor falla. «duda»: no contesta a tiempo o bloquea
// a los robots, algo habitual que no significa que esté caída.
async function probarEnlace(url) {
  try {
    const r = await fetch(url, { headers: NAVEGADOR, redirect: 'follow', signal: AbortSignal.timeout(25000) });
    if (!r.ok) return { como: [404, 410, 500, 502, 504].includes(r.status) ? 'mal' : 'duda', motivo: `error ${r.status}` };
    const html = (r.headers.get('content-type') || '').includes('html') ? (await r.text()).slice(0, 600000) : '';
    return { como: 'bien', final: r.url || url, html };
  } catch (e) {
    const motivo = String(e.cause?.code || e.cause?.message || e.message);
    return FALLOS_DE_RED.test(motivo)
      ? { como: 'mal', motivo: 'la dirección no responde' }
      : { como: 'duda', motivo };
  }
}

const hablaEspanol = html =>
  /hreflang=["']?es(-[a-z0-9]+)?["'\s>]/i.test(html) || /<html[^>]*\slang=["']?es(-[a-z0-9]+)?["'\s>]/i.test(html);

async function revisarEnlaces() {
  const fichas = [
    ...productos.filter(p => p.url && !p.cerrado).map(p => ({ clave: p.id, nombre: p.name, url: p.url, producto: p.id })),
    ...chats.filter(c => c.web).map(c => ({ clave: `chat:${c.id}`, nombre: c.nombre, url: c.web.url })),
  ];
  const vistos = {};
  await enTandas(fichas, 20, async f => {
    let r = await probarEnlace(f.url);
    if (r.como === 'mal') {
      await new Promise(ok => setTimeout(ok, 8000));
      r = await probarEnlace(f.url);
    }
    vistos[f.clave] = r;
  });

  const cuenta = como => Object.values(vistos).filter(v => v.como === como).length;
  resumen.push(`Enlaces: ${cuenta('bien')} bien, ${cuenta('duda')} sin poder comprobar, ${cuenta('mal')} mal.`);
  for (const f of fichas) if (vistos[f.clave].como !== 'bien') resumen.push(`  ${vistos[f.clave].como}: ${f.nombre} (${vistos[f.clave].motivo})`);
  if (cuenta('bien') < fichas.length * 0.4) throw new Error('fallan demasiados enlaces a la vez: parece un problema de red');

  for (const f of fichas) {
    const v = vistos[f.clave];
    const antes = estado.enlaces[f.clave];
    if (v.como === 'mal') {
      // «ultima» evita contar dos veces si se lanza a mano el mismo día.
      if (!antes) estado.enlaces[f.clave] = { desde: HOY, ultima: HOY, dias: 1, motivo: v.motivo };
      else if (antes.ultima !== HOY) Object.assign(antes, { ultima: HOY, dias: antes.dias + 1, motivo: v.motivo });
      if (estado.enlaces[f.clave].dias === DIAS_PARA_AVISAR)
        anunciar('aviso', `El enlace de ${f.nombre} no funciona`, `Lleva ${DIAS_PARA_AVISAR} días sin abrirse (${v.motivo}).`, null, f.producto);
    } else if (v.como === 'bien') {
      if (antes?.dias >= DIAS_PARA_AVISAR) anunciar('cambia', `${f.nombre} vuelve a funcionar`, 'Su enlace se abre de nuevo.', f.url, f.producto);
      delete estado.enlaces[f.clave];

      const destino = dominio(v.final);
      const conocido = estado.redirige[f.clave];
      if (destino !== dominio(f.url)) {
        if (conocido !== destino && estado.revisado)
          anunciar('aviso', `${f.nombre} lleva ahora a ${destino}`, 'Puede ser un cambio de nombre o de dueño. Está pendiente de revisar.', f.url, f.producto);
        estado.redirige[f.clave] = destino;
      } else delete estado.redirige[f.clave];

      if (f.producto && !estado.espanol[f.producto] && hablaEspanol(v.html)) estado.espanol[f.producto] = 'web';
    }
  }
  for (const clave of [...Object.keys(estado.enlaces), ...Object.keys(estado.redirige)])
    if (!vistos[clave]) { delete estado.enlaces[clave]; delete estado.redirige[clave]; }
}

// Las fichas de la App Store dicen en qué idiomas está cada app. El número de la app sale del
// campo «app» del producto o de su enlace, y se pregunta por todas las de un país a la vez.
async function revisarIdiomas() {
  const apps = productos.filter(p => !p.cerrado && !estado.espanol[p.id]).map(p => {
    const [, pais, app] = p.url.match(/apps\.apple\.com\/([a-z]{2})\/.*id(\d+)/) || [];
    return { id: p.id, app: p.app || app, pais: p.app ? 'es' : pais };
  }).filter(a => a.app);
  for (const pais of new Set(apps.map(a => a.pais))) {
    const suyas = apps.filter(a => a.pais === pais);
    const r = await pedirJSON(`https://itunes.apple.com/lookup?id=${suyas.map(a => a.app).join(',')}&country=${pais}`);
    for (const ficha of r.results) {
      const suya = suyas.find(a => a.app === String(ficha.trackId));
      if (suya && ficha.languageCodesISO2A?.includes('ES')) estado.espanol[suya.id] = 'App Store';
    }
  }
  resumen.push(`Idiomas: ${Object.keys(estado.espanol).length} productos ofrecen español.`);
}

/* ---------- 2. Chats sin interfaz propia ---------- */

const plano = id => id.toLowerCase().split('/').at(-1).replace(/[^a-z0-9]+/g, '');
const cuandoSale = segundos => new Date(segundos * 1000).toISOString().slice(0, 10);

async function revisarChats() {
  const enHF = (await pedirJSON('https://router.huggingface.co/v1/models')).data;
  const enOR = (await pedirJSON('https://openrouter.ai/api/v1/models')).data;
  if (enHF?.length < 30 || enOR?.length < 100) throw new Error('las listas de modelos llegan incompletas');
  const hf = new Set(enHF.map(m => m.id));
  const gratis = new Set(enOR.filter(m => m.id.endsWith(':free')).map(m => m.id.replace(/:free$/, '')));
  const primeraVez = !estado.vistos.length;

  const hfAntes = new Set(estado.hf), gratisAntes = new Set(estado.gratisOR);
  estado.hf = chats.filter(c => hf.has(c.hf)).map(c => c.hf).sort();
  estado.gratisOR = chats.filter(c => gratis.has(c.openrouter)).map(c => c.openrouter).sort();
  resumen.push(`Chats: ${estado.hf.length} en HuggingChat y ${estado.gratisOR.length} gratis en OpenRouter, de ${chats.length}.`);

  if (!primeraVez) for (const c of chats) {
    if (hfAntes.has(c.hf) && !hf.has(c.hf)) anunciar('sale', `${c.nombre} ya no está en HuggingChat`, 'Nadie lo sirve allí en este momento.', c.ficha);
    if (gratisAntes.has(c.openrouter) && !gratis.has(c.openrouter)) anunciar('cambia', `${c.nombre} deja de ser gratis en OpenRouter`, 'Se puede seguir usando con saldo.', c.ficha);
    if (!gratisAntes.has(c.openrouter) && gratis.has(c.openrouter)) anunciar('cambia', `${c.nombre} se puede usar gratis en OpenRouter`, 'Hace falta una cuenta, sin tarjeta.', `https://openrouter.ai/${c.openrouter}:free`);
  }
  for (const e of enEspera) if (hf.has(e.hf) && !estado.vistos.includes(e.hf))
    anunciar('entra', `${e.nombre} ya se puede probar en un chat`, 'Ha aparecido en HuggingChat.', `https://huggingface.co/chat/models/${e.hf}`);

  // Modelos nuevos: recientes, que no estén ya en la lista ni tengan chat propio en el ranking.
  const conocidos = new Set([...chats, ...enEspera].flatMap(c => [c.hf, c.openrouter]).filter(Boolean).map(plano));
  const candidatos = [
    ...enHF.map(m => ({ id: m.id, donde: 'HuggingChat', enlace: `https://huggingface.co/chat/models/${m.id}`, fecha: m.created ? cuandoSale(m.created) : null })),
    ...enOR.filter(m => m.id.endsWith(':free') && (m.architecture?.output_modalities || ['text']).includes('text'))
      .map(m => ({ id: m.id.replace(/:free$/, ''), donde: 'OpenRouter, gratis', enlace: `https://openrouter.ai/${m.id}`, fecha: cuandoSale(m.created) })),
  ].filter(m => !m.id.startsWith('~') && !CON_CHAT_PROPIO.has(m.id.split('/')[0].toLowerCase()) && !conocidos.has(plano(m.id)));

  const anteriores = new Map(estado.detectados.map(d => [d.id, d]));
  const detectados = new Map();
  for (const m of candidatos) {
    // HuggingChat vuelve a sacar a veces modelos de hace años: solo cuentan los recientes.
    const reciente = m.fecha ? diasEntre(m.fecha, HOY) <= DIAS_COMO_NUEVO : !primeraVez;
    const nuevo = reciente && !estado.vistos.includes(m.id);
    const previo = anteriores.get(m.id);
    if (!nuevo && !previo) continue;
    const visto = previo?.visto || (primeraVez ? m.fecha : HOY);
    if (diasEntre(visto, HOY) > DIAS_COMO_NUEVO) continue;
    const repetido = [...detectados.values()].find(d => plano(d.id) === plano(m.id));
    if (repetido) { if (m.donde.includes('gratis')) Object.assign(repetido, { donde: m.donde, enlace: m.enlace }); continue; }
    detectados.set(m.id, { id: m.id, visto, donde: m.donde, enlace: m.enlace });
    if (!previo && !primeraVez) anunciar('entra', `Modelo nuevo para chatear: ${m.id.split('/').at(-1)}`, `Detectado en ${m.donde}. Sin revisar todavía.`, m.enlace);
  }
  estado.detectados = [...detectados.values()].sort((a, b) => b.visto.localeCompare(a.visto) || a.id.localeCompare(b.id)).slice(0, 15);
  estado.vistos = [...new Set([...estado.vistos, ...enHF.map(m => m.id), ...candidatos.map(m => m.id)])].sort();
  resumen.push(`Modelos nuevos sin revisar: ${estado.detectados.length}.`);
}

/* ---------- 3. Clasificación de Arena ---------- */

const ARENAS = [
  ['texto', 'text_style_control', 'Conversar'],
  ['web', 'webdev', 'Programar webs'],
  ['busqueda', 'search', 'Buscar en internet'],
  ['imagen', 'text_to_image', 'Crear imágenes'],
  ['video', 'text_to_video', 'Crear vídeos'],
];

async function revisarArena() {
  for (const [clave, config, titulo] of ARENAS) {
    try {
      const consulta = new URLSearchParams({ dataset: 'lmarena-ai/leaderboard-dataset', config, split: 'latest', offset: '0', length: '100' });
      const generales = (await pedirJSON(`https://datasets-server.huggingface.co/rows?${consulta}`)).rows
        .map(({ row }) => row).filter(row => row.category === 'overall').sort((a, b) => a.rank - b.rank).slice(0, 10);
      const filas = generales.map(row => ({
        puesto: row.rank, modelo: row.model_name, empresa: row.organization, puntos: Math.round(row.rating), licencia: row.license,
      }));
      if (filas.length < 10 || filas[0].puesto !== 1 || !filas[0].modelo || !filas[0].puntos) throw new Error('tabla incompleta');
      const fecha = String(generales[0].leaderboard_publish_date).slice(0, 10);
      const antes = clasificaciones.arena[clave];
      if (antes?.filas[0] && antes.filas[0].modelo !== filas[0].modelo && fecha >= antes.fecha)
        anunciar('cambia', `Arena: ${filas[0].modelo} es el nuevo número 1 en «${titulo.toLowerCase()}»`, `Hasta ahora lo era ${antes.filas[0].modelo}.`, 'https://arena.ai/leaderboard');
      if (!antes || fecha >= antes.fecha) clasificaciones.arena[clave] = { titulo, fecha, filas };
      resumen.push(`Arena, ${titulo.toLowerCase()}: ${filas[0].modelo} (${fecha}).`);
    } catch (e) { resumen.push(`Arena, ${titulo.toLowerCase()}: se queda como estaba (${e.message}).`); }
  }
}

/* ---------- Todo junto ---------- */

for (const parte of [revisarEnlaces, revisarIdiomas, revisarChats, revisarArena]) {
  // Cada parte trabaja sobre una copia: si falla a medias, no deja datos sueltos.
  const copia = structuredClone({ estado, novedades }), inicio = Date.now();
  try { await parte(); } catch (e) {
    resumen.push(`${parte.name}: no se ha podido completar (${e.message}). Se quedan los datos anteriores.`);
    for (const k of Object.keys(estado)) delete estado[k];
    Object.assign(estado, copia.estado);
    novedades.splice(0, novedades.length, ...copia.novedades);
  }
  console.log(resumen.splice(0).join('\n') + `\n(${Math.round((Date.now() - inicio) / 1000)} s)\n`);
}
estado.revisado = true;

// De las novedades automáticas se guardan las 60 últimas; las escritas a mano, todas.
let automaticas = 0;
const guardadas = novedades.filter(n => !n.auto || ++automaticas <= 60).sort((a, b) => b.fecha.localeCompare(a.fecha));

guardar('estado', estado);
guardar('novedades', guardadas);
guardar('clasificaciones', clasificaciones);
process.exit(0); // sin esto, una web que deje la conexión abierta mantendría el programa en marcha
