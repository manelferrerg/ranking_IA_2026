// Monta index.html a partir de plantilla.html y de los archivos de datos/.
// Si los datos tienen un error (puestos repetidos, avisos que no existen…), se para sin escribir nada.
import { readFileSync, writeFileSync } from 'node:fs';
import { RAIZ, leer, guardar, hoyEnMadrid, diasEntre } from './comun.mjs';

const productos = leer('productos'), avisos = leer('avisos'), chats = leer('chats'), enEspera = leer('chats-en-espera');
const novedades = leer('novedades'), clas = leer('clasificaciones'), estado = leer('estado'), como = leer('como-se-hizo');
// Con --hoy se pone la fecha de hoy como «último cambio». Lo hace actualizar.sh solo si la página ha cambiado.
if (process.argv.includes('--hoy')) { estado.publicado = hoyEnMadrid(); guardar('estado', estado); }
const avisoPor = new Map(avisos.map(a => [a.id, a])), productoPor = new Map(productos.map(p => [p.id, p]));

/* ---------- Tipos de IA ---------- */
// Cada producto tiene en productos.json su tipo («cat») y su grupo dentro del tipo («sub»).
// «y»: los que son de otro tipo pero también sirven para esto, según el campo «types».
// «arena»: qué clasificación de Arena le corresponde, si hay alguna.
const TIPOS = [
  { id: 'chat', titulo: 'Chat y búsqueda', subs: ['Asistentes', 'Buscadores con IA', 'Probar y comparar modelos', 'Navegadores y apps con IA dentro', 'Personajes y compañía'], y: ['También tienen chat o buscador', /chat|búsqueda/], arena: 'texto' },
  { id: 'imagen', titulo: 'Imágenes y diseño', subs: ['Crear imágenes', 'Retocar fotos', 'Diseño y anuncios', 'Modelos 3D'], y: ['También crean imágenes', /generación de imágenes/], arena: 'imagen' },
  { id: 'video', titulo: 'Vídeo', subs: ['Crear vídeos', 'Presentadores virtuales', 'Editar vídeos'], y: ['También hacen vídeos', /vídeo/], arena: 'video' },
  { id: 'audio', titulo: 'Voz, música y audio', subs: ['Voz y doblaje', 'Música', 'Transcribir reuniones y audios'], y: ['También trabajan con voz o sonido', /voz|música|transcripción/] },
  { id: 'codigo', titulo: 'Programación', subs: ['Programar con IA', 'Crear apps y webs sin programar', 'Modelos y herramientas para desarrolladores'], y: ['También sirven para programar', /programación/], arena: 'web' },
  { id: 'texto', titulo: 'Escritura y presentaciones', subs: ['Escribir y corregir', 'Presentaciones'], y: ['También escriben o hacen presentaciones', /escritura|presentaciones/] },
  { id: 'trabajo', titulo: 'Trabajo y automatización', subs: ['Notas y documentos', 'Agentes y automatización'], y: ['También ayudan en el trabajo', /productividad|automatización/] },
  { id: 'estudio', titulo: 'Estudio y traducción', subs: ['Deberes', 'Investigación', 'Traducir'], y: ['También sirven para estudiar', /educación/] },
];

/* ---------- Comprobaciones ---------- */
const errores = [];
// Los productos cerrados («cerrado»: true) no llevan puesto ni nota, y van en un grupo aparte.
const activos = productos.filter(p => !p.cerrado).sort((a, b) => a.n - b.n), cerrados = productos.filter(p => p.cerrado);
activos.forEach((p, i) => {
  if (p.n !== i + 1) errores.push(`El puesto ${i + 1} falta o está repetido (${p.name}).`);
  if (!(p.score >= 0 && p.score <= 100)) errores.push(`${p.name} no tiene una nota de 0 a 100.`);
  if (i && p.score > activos[i - 1].score) errores.push(`${p.name} tiene más nota que el puesto anterior.`);
});
for (const p of cerrados) if (p.n || p.score) errores.push(`${p.name} está cerrado: no debe llevar puesto ni nota.`);
for (const p of productos) {
  if (p.url && !/^https:\/\//.test(p.url)) errores.push(`Enlace no válido en ${p.name}.`);
  if (!TIPOS.some(t => t.id === p.cat && t.subs.includes(p.sub))) errores.push(`${p.name} no tiene un tipo y un grupo válidos.`);
  for (const a of p.inc) if (!avisoPor.has(a)) errores.push(`${p.name} cita un aviso que no existe: ${a}.`);
}
if (productoPor.size !== productos.length) errores.push('Hay productos con el mismo identificador.');
for (const n of novedades) {
  if (!/^\d{4}-\d\d-\d\d$/.test(n.fecha)) errores.push(`Fecha no válida en la novedad «${n.titulo}».`);
  if (n.producto && !productoPor.has(n.producto)) errores.push(`La novedad «${n.titulo}» cita un producto que no existe: ${n.producto}.`);
}
if (errores.length) { console.error(errores.join('\n')); process.exit(1); }

/* ---------- Piezas ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);
const buscable = s => esc(s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dia = f => `${+f.slice(8)} ${MESES[f.slice(5, 7) - 1].slice(0, 3)}`;
const fechaLarga = f => `${+f.slice(8)} de ${MESES[f.slice(5, 7) - 1]} de ${f.slice(0, 4)}`;
const mes = f => `${mayus(MESES[f.slice(5, 7) - 1])} de ${f.slice(0, 4)}`;
const chev = '<span class="chev" aria-hidden="true"></span>';
const pill = (texto, clase = '') => `<span class="pill ${clase}">${esc(texto)}</span>`;
const fuera = (url, texto, clase = '') => `<a href="${esc(url)}" target="_blank" rel="noopener"${clase ? ` class="${clase}"` : ''}>${esc(texto)}</a>`;
const enlaces = html => html.replace(/<a href=/g, '<a target="_blank" rel="noopener" href=');
const numero = n => String(n).replace('.', ',');
const agrupar = (lista, clave) => lista.reduce((m, x) => m.set(clave(x), [...(m.get(clave(x)) || []), x]), new Map());

const ICONOS = {
  ranking: '<path d="M4 20v-7h5v7M9 20V5h6v15M15 20V10h5v10M2 20h20"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  imagen: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M4 17l5-4 3 2.5 4-4.5 5 5"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
  audio: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  codigo: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"/>',
  texto: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  trabajo: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  estudio: '<path d="M2 9l10-5 10 5-10 5zM6 11.5V16c3 2.5 9 2.5 12 0v-4.5"/>',
  chats: '<path d="M4 6l6 6-6 6M12 18h8"/>',
  novedades: '<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>',
  clasificaciones: '<path d="M4 20h16M7 16v-5M12 16V6M17 16V9"/>',
  avisos: '<path d="M12 4l9 16H3zM12 10v5M12 17.5v.1"/>',
  como: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.1"/>',
};
// Colores de las barras: magenta con letra blanca, coral y verde con letra negra, y un tono suave para lo secundario.
const COLOR = { magenta: '#D0417E', coral: '#f87c56;--pt:#111;--pn:rgba(255,255,255,.45)', verde: '#92b558;--pt:#111;--pn:rgba(255,255,255,.45)', suave: 'var(--wing);--pt:var(--ink);--pn:var(--chip)', tinta: 'light-dark(#111,#34343a);--pn:rgba(255,255,255,.2)' };
const seccion = (id, titulo, color, n, dentro, { filtra = false, tipo = false, intro = '' } = {}) => `
<details class="sec${tipo ? ' tipo' : ''}" id="${id}"${filtra ? ' data-filtra' : ''} style="--pb:${COLOR[color]}"><summary><svg viewBox="0 0 24 24" aria-hidden="true">${ICONOS[id]}</svg><h2>${titulo}</h2>${n === '' ? '<span></span>' : `<span class="n">${n}</span>`}${chev}</summary>
<div class="dentro">${intro ? `<p class="intro">${intro}</p>` : ''}${filtra ? '<p class="intro vacio" hidden>Nada coincide aquí con los filtros.</p>' : ''}${dentro}</div></details>`;
// Un grupo «aparte» no se abre solo al abrir su barra.
const grupo = (titulo, n, dentro, { id = '', filtra = false, aparte = false } = {}) =>
  `<details class="grp"${id ? ` id="${id}"` : ''}${filtra ? ' data-filtra' : ''}${aparte ? ' data-aparte' : ''}><summary><span>${titulo}</span>${n === '' ? '' : `<small${filtra ? ' class="cuantos"' : ''}>${n}</small>`}${chev}</summary><div class="gin">${dentro}</div></details>`;

/* ---------- Ranking ---------- */
const espanol = p => p.espanol ?? Boolean(estado.espanol[p.id]);
const separar = nombre => { const m = nombre.match(/^(.*?)\s*\((.*)\)$/); return m ? [m[1], m[2]] : [nombre, '']; };
const puestoA16z = s => s.replace(/\bW(?=\s?\d)/g, 'Web ').replace(/\bM(?=\s?\d)/g, 'Móvil ').replace(/\bG(?=\s?\d)/g, 'Gasto ').replace('G excluido', 'Gasto: excluido').replace('Lista', 'Solo en la').replace('Texto a16z', 'Citado en el texto, sin puesto').replace(/ {2,}/g, ' ');
const citasDeAviso = new Map(avisos.map(a => [a.id, productos.filter(p => p.inc.includes(a.id)).length]));
const estrella = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z"/></svg>';
const corto = t => t.replace('generación de imágenes', 'imágenes').replace('edición multimedia', 'edición').replace(/^Otro \((.*)\)$/, '$1').replace(/ \(.*/, '');
const marcas = m => { const x = m.filter(Boolean); return x.length ? `<p class="pills" style="margin:0">${x.join('')}</p>` : ''; };
const procedencia = p => p.origin === 'Solo ejemplos' ? `Solo en ${p.ej} de los 17 ejemplos` : p.origin + (p.ej ? `; también en ${p.ej} de los 17 ejemplos` : '');
const dato = (t, d) => d ? `<div><dt>${t}</dt><dd>${esc(d)}</dd></div>` : '';

const linea = (p, puesto) => {
  const [nombre, extra] = separar(p.name), caido = estado.enlaces[p.id]?.dias >= 3;
  return `<summary><span class="pos">${p.cerrado ? '–' : puesto}</span><span class="quien"><b>${esc(nombre)}</b><small>${esc(extra ? `${mayus(extra)} · ` : '')}${esc(mayus(p.types.split(' · ').slice(0, 3).map(corto).join(', ')))}</small>${p.status ? pill(p.status, p.cerrado ? 'neg' : 'mid') : ''}${caido ? pill('Enlace caído', 'mid') : ''}</span>${p.cerrado ? '<span></span>' : `<span class="nota"><i style="--n:${p.score}%"></i>${p.score}</span>`}${chev}</summary>`;
};
const botonFav = p => `<button type="button" class="fav" data-fav="${p.id}" aria-pressed="false" aria-label="Favorita: ${esc(separar(p.name)[0])}">${estrella}</button>`;
// En el ranking general solo va la línea; al abrirla, la página copia el detalle de la ficha de su tipo.
const filaGeneral = p => `<li class="fila${p.cerrado ? ' cerrada' : ''}" data-id="${p.id}"><details>${linea(p, p.n)}</details>${botonFav(p)}</li>`;

function fichaProducto(p, puesto) {
  const es = espanol(p), adonde = estado.redirige[p.id], datos = {
    id: p.id, p: p.n, s: p.score, n: separar(p.name)[0], m: p.maker, u: p.url, o: p.origin, x: buscable(`${p.name} ${p.maker} ${p.types} ${p.sub}`),
    t: p.types.split(' · ').map(t => t.replace(/ \(.*/, '')).join('|'), g: p.gratis ? 1 : '', r: p.sinRegistro ? 1 : '', a: p.abierto ? 1 : '', e: es ? 1 : '',
  };
  const attrs = Object.entries(datos).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `data-${k}="${k === 'x' ? v : esc(v)}"`).join(' ');
  const suyos = p.inc.map(id => avisoPor.get(id)), alAviso = a => `<button type="button" class="ir" data-ir="a-${a.id}">${esc(a.titulo)} ›</button>`;
  const susAvisos = suyos.filter(a => a.grupo).map(a => `<div class="aviso">${citasDeAviso.get(a.id) > 3 ? alAviso(a) : `<b>${esc(a.titulo)}</b>${enlaces(a.html)}`}</div>`).join('')
    + (suyos.some(a => !a.grupo) ? `<p class="pie" style="margin:0">Sobre los datos: ${suyos.filter(a => !a.grupo).map(alAviso).join(' · ')}</p>` : '');
  return `<li class="fila${p.cerrado ? ' cerrada' : ''}" id="p-${p.id}" ${attrs}><details>${linea(p, puesto)}
<div class="det">${marcas([p.gratis && pill('Gratis', 'ok'), p.sinRegistro && pill('Sin registro', 'ok'), p.abierto && pill('Código abierto', 'ok'), es && pill('En español', 'ok')])}<dl>${dato('Quién lo hace', p.maker)}${dato('Tipo', mayus(p.types))}${dato('Precio', p.pay)}${dato('Dónde funciona', p.access)}${dato('Sin registro', p.sinRegistro)}${dato('Código abierto', p.abierto)}${dato('Puesto general', p.n && `${p.n} de ${activos.length}`)}${dato('Puesto en a16z', p.a16z === '—' ? 'No aparece' : puestoA16z(p.a16z))}${dato('De dónde sale', procedencia(p))}${dato('Puesto en el artículo', p.art)}</dl>${susAvisos}
<div class="acts">${p.url ? fuera(p.url, p.cerrado ? 'Ver su web' : `Abrir ${adonde || p.label}`, 'btn pri') : ''}<button type="button" class="btn" data-oculta="${p.id}">No me interesa</button></div></div></details>${botonFav(p)}</li>`;
}
const seccionesPorTipo = TIPOS.map((t, i) => {
  const suyos = activos.filter(p => p.cat === t.id), cerradas = cerrados.filter(p => p.cat === t.id);
  const lista = l => `<ul class="lista">${l.map((p, k) => fichaProducto(p, k + 1)).join('')}</ul>`;
  const mejor = clas.arena[t.arena];
  const otros = activos.filter(p => p.cat !== t.id && t.y[1].test(p.types));
  return seccion(t.id, t.titulo, ['magenta', 'coral', 'verde'][i % 3], suyos.length, t.subs.map(sub => {
    const del = suyos.filter(p => p.sub === sub);
    return del.length ? grupo(sub, del.length, lista(del), { filtra: true }) : '';
  }).join('') + (cerradas.length ? grupo('Cerradas', cerradas.length, lista(cerradas), { filtra: true, aparte: true }) : '') + (otros.length ? `<p class="otros"><b>${t.y[0]}:</b> ${otros.map(p => `<button type="button" class="ir" data-ir="p-${p.id}">${esc(separar(p.name)[0])}</button>`).join(', ')}.</p>` : ''), { filtra: true, tipo: true, intro: mejor ? `Mejor modelo para ${esc(mejor.titulo.toLowerCase())} según Arena: <button type="button" class="ir" data-ir="arena-${t.arena}">${esc(mejor.filas[0].modelo)} ›</button>` : '' });
}).join('');

const TRAMOS = [[80, 100], [70, 79], [60, 69], [50, 59], [40, 49], [0, 39]];
const tramos = TRAMOS.map(([de, a]) => {
  const suyos = activos.filter(p => p.score >= de && p.score <= a); if (!suyos.length) return '';
  const notas = [...new Set(suyos.map(p => p.score))];
  const rango = notas.length > 1 ? `nota ${notas.at(-1)} a ${notas[0]}` : `nota ${notas[0]}`;
  return grupo(`Puestos ${suyos[0].n} a ${suyos.at(-1).n} <small>· ${rango}</small>`, suyos.length, `<ul class="lista">${suyos.map(filaGeneral).join('')}</ul>`, { filtra: true });
}).join('') + (cerrados.length ? grupo('Cerradas, sin puesto', cerrados.length, `<ul class="lista">${cerrados.map(filaGeneral).join('')}</ul>`, { filtra: true, aparte: true }) : '')
  + grupo('Todos en este orden', '', '<ul class="lista" id="plana"></ul>', { id: 'grupoPlano', filtra: true, aparte: true })
  + '<details class="grp" id="misOcultas" hidden><summary><span>Las que has ocultado</span><small id="nOcultas"></small>' + chev + '</summary><div class="gin"><ul class="tabla" id="listaOcultas"></ul></div></details>';

/* ---------- Chats sin interfaz propia ---------- */
const orLibre = c => estado.gratisOR.includes(c.openrouter), enHF = c => c.hf && estado.hf.includes(c.hf);
const CUENTA = { 'sí': 'Pide cuenta gratuita.', no: 'Sin cuenta.', 'sin confirmar': 'Puede pedir cuenta.' };
function fichaChat(c) {
  const caido = estado.enlaces[`chat:${c.id}`]?.dias >= 3, gratis = orLibre(c) || (c.web?.gratis && !caido), sinCuenta = c.web?.cuenta === 'no';
  const sitios = [
    c.web && [c.web.url, c.web.nombre, `${CUENTA[c.web.cuenta]}${c.web.gratis ? ' Gratis.' : ''}`],
    orLibre(c) && [`https://openrouter.ai/${c.openrouter}:free`, 'OpenRouter', 'Gratis con cuenta y sin tarjeta: 50 mensajes al día.'],
    !orLibre(c) && c.openrouter && [`https://openrouter.ai/${c.openrouter}`, 'OpenRouter', 'Con cuenta y saldo.'],
    enHF(c) && [`https://huggingface.co/chat/models/${c.hf}`, 'HuggingChat', 'Con cuenta y saldo.'],
  ].filter(Boolean);
  const attrs = [`data-id="chat-${c.id}"`, `data-n="${esc(c.nombre)}"`, gratis && 'data-g="1"', sinCuenta && 'data-r="1"', 'data-a="1"', c.espanol && 'data-e="1"', 'data-t="chat"'].filter(Boolean).join(' ');
  return `<li class="fila sinfav sinpos" id="c-${c.id}" ${attrs} data-x="${buscable(`${c.nombre} ${c.quien} ${c.que} chat`)}"><details><summary><span class="quien"><b>${esc(c.nombre)}</b><small>${esc(c.quien)}</small></span><span class="pills">${sinCuenta ? pill('Sin registro', 'ok') : ''}${gratis ? pill('Gratis', 'ok') : pill('De pago', 'gris')}</span>${chev}</summary>
<div class="det"><p style="margin:0">${esc(c.que)}</p><dl>${dato('Licencia', c.licencia)}${dato('Idiomas', c.idiomas)}${dato('Tamaño', c.tamano)}</dl><ul class="tabla">${sitios.map(([u, n, t]) => `<li style="grid-template-columns:minmax(0,1fr) auto"><span><b>${esc(n)}</b><small>${esc(t)}</small></span>${fuera(u, 'Abrir', 'btn')}</li>`).join('')}</ul><p class="pie" style="margin:0">${fuera(c.ficha, 'Ficha del modelo')} · Revisado el ${fechaLarga(c.comprobado)}</p></div></details></li>`;
}
const porGratis = l => [...l].sort((a, b) => (orLibre(b) || b.web?.cuenta === 'no') - (orLibre(a) || a.web?.cuenta === 'no'));
const deWeb = chats.filter(c => c.grupo === 'web'), deModelo = chats.filter(c => c.grupo === 'modelo');
const seccionChats = grupo('Webs para probar modelos', deWeb.length, `<ul class="lista">${porGratis(deWeb).map(fichaChat).join('')}</ul>`, { filtra: true })
  + grupo('Modelos abiertos', deModelo.length, `<ul class="lista">${porGratis(deModelo).map(fichaChat).join('')}</ul>`, { filtra: true })
  + (estado.detectados.length ? grupo('Recién aparecidos, sin revisar', estado.detectados.length, `<p class="intro">Los encuentra la revisión diaria. Los que merezcan la pena pasan arriba.</p><ul class="tabla">${estado.detectados.map(d => `<li style="grid-template-columns:minmax(0,1fr) auto"><span><b>${esc(d.id.split('/').at(-1))}</b><small>${esc(d.id.split('/')[0])} · ${esc(d.donde)} · ${dia(d.visto)}</small></span>${fuera(d.enlace, 'Abrir', 'btn')}</li>`).join('')}</ul>`) : '')
  + grupo('Todavía sin chat', enEspera.length, `<p class="intro">Modelos interesantes que se pueden descargar, pero que aún no están en ningún chat público que haya encontrado. La revisión diaria avisa si aparecen.</p>${enEspera.map(e => `<article class="art"><h3>${esc(e.nombre)}</h3><p>${esc(e.quien)}. ${esc(e.que)} ${fuera(`https://huggingface.co/${e.hf}`, 'Ficha')}</p></article>`).join('')}`);

/* ---------- Clasificaciones ---------- */
const EMPRESAS = { google: 'gemini', anthropic: 'claude', openai: 'chatgpt', meta: 'meta-ai', moonshot: 'kimi', moonshotai: 'kimi', zai: 'z-ai', 'z.ai': 'z-ai', zhipu: 'z-ai', alibaba: 'qwen', qwen: 'qwen', xai: 'grok', spacexai: 'grok', spacexsi: 'grok', deepseek: 'deepseek', minimax: 'minimax', microsoft: 'microsoft-copilot', 'microsoft-ai': 'microsoft-copilot', perplexity: 'perplexity', bytedance: 'doubao', runway: 'runway', kling: 'kling-ai', klingai: 'kling-ai', kuaishou: 'kling-ai', ideogram: 'ideogram', adobe: 'adobe-firefly', leonardo: 'leonardo-ai', recraft: null };
const NOMBRES = { openai: 'OpenAI', xai: 'xAI', zai: 'Z.ai', bfl: 'Black Forest Labs', 'black-forest-labs': 'Black Forest Labs', bytedance: 'ByteDance', deepseek: 'DeepSeek', minimax: 'MiniMax', klingai: 'Kling AI', spacexsi: 'SpaceXSI', spacexai: 'SpaceXAI', 'microsoft-ai': 'Microsoft' };
const irA = id => id && productoPor.has(id) ? `<button type="button" class="ir" data-ir="p-${id}">Ver ${esc(separar(productoPor.get(id).name)[0])} ›</button>` : '';
const arenas = Object.entries(clas.arena).map(([clave, a]) => grupo(esc(a.titulo), `${esc(a.filas[0].modelo)}`, `<ul class="tabla">${a.filas.map(f => `<li><span class="pos">${f.puesto}</span><span><b>${esc(f.modelo)}</b><small>${esc(NOMBRES[f.empresa] || mayus(f.empresa))}</small> ${irA(EMPRESAS[f.empresa?.toLowerCase()])}</span><span class="v">${f.puntos}</span></li>`).join('')}</ul><p class="pie">Puntos según los votos de los usuarios, que eligen entre dos respuestas sin saber de qué modelo son. Tabla del ${fechaLarga(a.fecha)}. Fuente: ${fuera('https://arena.ai/leaderboard', 'Arena')}, ${fuera('https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset', 'datos')} con licencia CC BY 4.0.</p>`, { id: `arena-${clave}` })).join('');
const tr = clas.trafico, trafico = grupo('Visitas a las webs de chat', `${esc(tr.filas[0][0])}, ${numero(tr.filas[0][3])} %`, `<ul class="tabla">${tr.filas.map(([n, id, antes, ahora], i) => `<li><span class="pos">${i + 1}</span><span><b>${esc(n)}</b><small>Hace un año, ${numero(antes)} %</small></span><span class="v">${numero(ahora)} %</span><span class="barra"><i style="width:${Math.max(ahora, 0.6)}%"></i></span></li>`).join('')}</ul><p class="pie">Reparto mundial de visitas web en ${mes(`${tr.fecha}-01`).toLowerCase()}, sin contar las apps. Fuente: Similarweb, vía ${fuera(tr.fuente, 'OfficeChai')}.</p>`);

/* ---------- Novedades ---------- */
const TIPO = { entra: ['Entra', 'ok'], sale: ['Sale', 'neg'], cambia: ['Cambia', ''], aviso: ['Aviso', 'mid'], corrige: ['Corrección', 'gris'] };
const listaNovedades = [...agrupar(novedades, n => mes(n.fecha))].map(([m, l]) => grupo(m, l.length, l.map(n => `<article class="nov"><p class="cuando"><time datetime="${n.fecha}">${dia(n.fecha)}</time>${pill(...TIPO[n.tipo])}</p><div><b>${esc(n.titulo)}</b><p>${esc(n.texto)} ${n.enlace ? fuera(n.enlace, 'Fuente') : ''}${n.producto ? `${n.enlace ? ' · ' : ''}<button type="button" class="ir" data-ir="p-${n.producto}">Ver ficha</button>` : ''}</p></div></article>`).join(''))).join('');

/* ---------- Avisos y cómo se hizo ---------- */
const articulo = a => `<article class="art" id="a-${a.id}"><h3>${esc(a.titulo)}</h3><p>${enlaces(a.html)}</p></article>`;
const publicos = avisos.filter(a => a.grupo), internos = avisos.filter(a => !a.grupo);
const listaAvisos = [...agrupar(publicos, a => a.grupo)].map(([g, l]) => grupo(esc(g), l.length, l.map(articulo).join(''))).join('');
const puntos = l => `<ul class="puntos">${l.map(x => `<li>${enlaces(x)}</li>`).join('')}</ul>`;
const CAB = ['Ejemplo', 'Filas', 'Del artículo (54)', 'Solo a16z', 'Fuera de las fuentes', 'Posiciones comprobables', 'Erróneas', 'Observación'];
const comoSeHizo = [
  grupo('Cómo se pone la nota', '', `<p class="intro">${esc(como.metodo)}</p>`, { id: 'nota' }),
  grupo('Qué se actualiza solo', '', `<p class="intro">Cada noche, GitHub prueba los enlaces, busca modelos nuevos para chatear, comprueba cuáles siguen siendo gratis y guarda la clasificación de Arena. Solo publica si algo cambia. Un enlace se marca como caído después de tres días sin abrirse. Las notas y los puestos no cambian solos: se revisan una vez por semana.</p><p class="intro">Los filtros solo cuentan lo comprobado. «Sin registro» exige una fuente que lo diga, y «En español», que la web o la ficha de la App Store lo ofrezcan. Puede haber más productos que lo cumplan.</p>`),
  grupo('Origen de los datos y criterios', internos.length, internos.map(articulo).join('')),
  grupo('Menciones sin ficha propia', como.sinFila.length, `<p class="intro">Aparecían en los ejemplos, pero son modelos, funciones o apps que no son de IA generativa.</p>${como.sinFila.map(([n, t, a]) => `<article class="art"><h3>${esc(n)}</h3><p>${t}${a === '—' ? '' : ` <b>Ver:</b> ${a}.`}</p></article>`).join('')}`),
  grupo('Contraste de los 17 ejemplos', '', `<p class="intro">La primera versión, del 8 de octubre de 2026, se hizo comparando 17 listas de ejemplo con el artículo de Marketing4eCommerce y con a16z. Sumaban 166 nombres: 135 productos y 17 menciones sin ficha, una vez quitados los repetidos.</p><div class="scroll"><table><thead><tr>${CAB.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${como.ejemplos.map(f => `<tr>${f.map((c, i) => `<td${i < 7 ? ' class="num"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${puntos(como.conclusiones)}`),
  grupo('Puntos débiles', como.debiles.length, puntos(como.debiles)),
  grupo('Dudas sin resolver', como.dudas.length, puntos(como.dudas)),
  grupo('Siguiente paso', como.siguiente.length, puntos(como.siguiente)),
  grupo('Fuentes', como.fuentes.length, puntos(como.fuentes)),
].join('');

/* ---------- Página ---------- */
// Encima de las novedades va, a la vista, la de los últimos días que afecta al producto mejor situado.
// Si ninguna es de un producto, antes una escrita a mano que una automática.
const puesto = n => productoPor.get(n.producto)?.n ?? Infinity;
const destacada = novedades.filter(n => diasEntre(n.fecha, novedades[0].fecha) <= 7).sort((a, b) => puesto(a) - puesto(b) || !!a.auto - !!b.auto)[0];
const lider = clas.arena.texto;
const tira = (id, antes, texto) => `<button type="button" data-ir="${id}"><span>${antes} <b>${esc(texto)}</b> ›</span></button>`;
const tiras = `<div class="tiras">${tira('novedades', 'Novedad destacada:', destacada.titulo)}${lider ? tira('clasificaciones', 'Mejor modelo según Arena:', lider.filas[0].modelo) : ''}</div>`;

const secciones = [
  seccion('ranking', 'Ranking general', 'tinta', activos.length, tramos, { filtra: true, intro: 'La nota va de 0 a 100 y mide relevancia: utilidad, uso, interés profesional, calidad y estabilidad. <button type="button" class="ir" data-ir="nota">Cómo se pone ›</button>' }),
  '<p class="bloque">Por tipo de IA</p>',
  seccionesPorTipo,
  seccion('chats', 'Chats sin interfaz propia', 'verde', chats.length, seccionChats, { filtra: true, intro: 'Modelos abiertos que no tienen una app conocida, pero con los que se puede chatear. Van aparte porque no hay datos de uso para compararlos con los demás. <b>HuggingChat ya no es gratis en la práctica:</b> pide cuenta y saldo desde octubre de 2026.' }),
  '<p class="bloque">Para estar al día</p>',
  tiras,
  seccion('novedades', 'Novedades', 'suave', novedades.length, listaNovedades),
  seccion('clasificaciones', 'Qué dicen otras clasificaciones', 'suave', Object.keys(clas.arena).length + 1, arenas + trafico, { intro: 'Sirven de referencia para revisar las notas. Miden cosas distintas: Arena puntúa modelos, no productos.' }),
  seccion('avisos', 'Avisos sobre productos', 'suave', publicos.length, listaAvisos),
  seccion('como', 'Cómo se hizo', 'suave', '', comoSeHizo),
].join('\n');

const tiposUnicos = [...new Set(productos.flatMap(p => p.types.split(' · ').map(t => t.replace(/ \(.*/, ''))))].filter(t => t !== 'Otro').sort((a, b) => a.localeCompare(b, 'es'));
const opciones = (todas, l) => `<option value="">${todas}</option>` + l.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
const icono = readFileSync(`${RAIZ}/icono.svg`, 'utf8').trim().replace('<svg ', '<svg aria-hidden="true" ');

const piezas = {
  ICONO: icono,
  SUBTITULO: `${activos.length} IA para chatear, crear imágenes y vídeos, programar, escribir y más`,
  ESTADO: `Último cambio publicado el ${fechaLarga(estado.publicado)}.`,
  TIPOS: opciones('Todos los tipos', [...tiposUnicos.map(t => [t, mayus(t)]), ['Otro', 'Otro']]),
  ORIGENES: opciones('Todos los orígenes', [...new Set(productos.map(p => p.origin))].map(o => [o, o])),
  SECCIONES: secciones,
};
const pagina = Object.entries(piezas).reduce((t, [k, v]) => {
  if (!t.includes(`<!--${k}-->`)) throw new Error(`Falta el hueco ${k} en la plantilla`);
  return t.replace(`<!--${k}-->`, () => v);
}, readFileSync(`${RAIZ}/plantilla.html`, 'utf8'));
writeFileSync(`${RAIZ}/index.html`, pagina);
console.log(`index.html: ${activos.length} productos y ${cerrados.length} cerrados, ${chats.length} chats, ${novedades.length} novedades, ${Math.round(pagina.length / 1024)} KB.`);
