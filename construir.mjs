// Convierte la carpeta "contenido" en la web terminada, dentro de "dist".
import { readFile, writeFile, readdir, mkdir, rm, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import sharp from 'sharp';

const C = 'contenido', D = 'dist';
const json = async f => JSON.parse(await readFile(path.join(C, f), 'utf8'));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dominio = 'https://josevenditti.com';

const externo = u => /^https?:/.test(u);
const destino = u => externo(u) ? ' target="_blank" rel="noopener"' : '';
marked.use({ renderer: { link({ href, tokens }) { return `<a href="${esc(href)}"${destino(href)}>${this.parser.parseInline(tokens)}</a>`; } } });
const md = t => marked.parse(t || '');
const mdLinea = t => marked.parseInline(t || '', { breaks: true });
const plano = t => mdLinea(t).replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const corta = (t, n = 155) => t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…';

await rm(D, { recursive: true, force: true });
await mkdir(D + '/img', { recursive: true });

// ---------- imágenes: se reducen solas, da igual lo que pese el original ----------
const cache = new Map();
function foto(ref) {
  if (!cache.has(ref)) cache.set(ref, prepara(ref));
  return cache.get(ref);
}
async function prepara(ref) {
  const f = path.join(C, 'imagenes', decodeURIComponent(path.basename(ref)));
  if (!existsSync(f)) { console.warn('AVISO: no encuentro la imagen', ref); return null; }
  const buf = await readFile(f);
  const base = path.parse(f).name.normalize('NFD').replace(/[^\w-]+/g, '-').toLowerCase() + '-' + createHash('md5').update(buf).digest('hex').slice(0, 8);
  const m = await sharp(buf).metadata();
  const giro = (m.orientation || 1) >= 5;
  const w = giro ? m.height : m.width, h = giro ? m.width : m.height;
  const anchos = [...new Set([700, 1200, 1800].map(x => Math.min(x, w)))];
  await Promise.all(anchos.map(x => sharp(buf).rotate().resize(x).webp({ quality: 80 }).toFile(`${D}/img/${base}-${x}.webp`)));
  return { base, w, h, buf, anchos, src: x => `/img/${base}-${x}.webp` };
}
async function etiqueta(ref, alt, { sizes = '(max-width: 767px) 94vw, 57vw', primera = false } = {}) {
  const i = await foto(ref); if (!i) return '';
  return `<img src="${i.src(i.anchos.at(-1))}" srcset="${i.anchos.map(x => `${i.src(x)} ${x}w`).join(', ')}" sizes="${sizes}" width="${i.w}" height="${i.h}" alt="${esc(alt)}"${primera ? '' : ' loading="lazy"'} decoding="async">`;
}
async function tarjeta(ref) {           // imagen que sale al compartir el enlace
  const i = ref && await foto(ref); if (!i) return '';
  const n = `/img/${i.base}-compartir.jpg`;
  if (!existsSync(D + n)) await sharp(i.buf).rotate().resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 82 }).toFile(D + n);
  return n;
}

// ---------- contenido ----------
const A = await json('ajustes.json');
const { fechas } = await json('fechas.json');
const P = await Promise.all((await readdir(C + '/proyectos')).filter(f => f.endsWith('.json')).map(async f => ({ slug: path.parse(f).name, ...await json('proyectos/' + f) })));
const orden = p => Number.isFinite(p.orden) ? p.orden : Infinity;   // sin número = arriba del todo
P.sort((a, b) => orden(b) === orden(a) ? a.titulo.localeCompare(b.titulo) : orden(b) - orden(a));

// ---------- bloques ----------
function urlVideo(u) {
  let m = u.match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/|live\/)([\w-]{11})/);
  if (/youtu/.test(u) && m) return `https://www.youtube.com/embed/${m[1]}`;
  m = u.match(/vimeo\.com\/(?:video\/)?(\d+)(?:(?:\/|\?h=)(\w+))?/);
  if (m) return `https://player.vimeo.com/video/${m[1]}${m[2] ? '?h=' + m[2] : ''}`;
  return u;
}
async function bloque(b, titulo) {
  if (b.tipo === 'video' && b.url) return `<div class="video${b.mitad ? ' mitad' : ''}"><iframe src="${esc(urlVideo(b.url))}" title="${esc(titulo)} (video)" loading="lazy" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe></div>`;
  if (b.tipo === 'audio' && b.url) return `<iframe class="audio${/spotify/.test(b.url) ? ' estrecho' : ''}" src="${esc(b.url)}" height="${b.alto || 166}" title="${esc(titulo)} (audio)" loading="lazy" allow="autoplay; encrypted-media"></iframe>`;
  if (b.tipo === 'texto') return `<div class="texto centro">${md(b.texto)}</div>`;
  if (b.tipo === 'imagen' && b.imagen) {
    const i = await etiqueta(b.imagen, b.descripcion || titulo);
    return (b.enlace ? `<a class="foto" href="${esc(b.enlace)}"${destino(b.enlace)}>${i}</a>` : `<span class="foto ampliable">${i}</span>`) + (b.pie ? `<div class="texto centro"><h2>${mdLinea(b.pie)}</h2></div>` : '');
  }
  if (b.tipo === 'galeria') {
    const fs = await Promise.all((b.imagenes || []).map(async x => { const i = await foto(x); return i && { r: i.w / i.h, t: await etiqueta(x, titulo, { sizes: '(max-width: 767px) 94vw, 29vw' }) }; }));
    return `<div class="galeria">${fs.filter(Boolean).map(f => `<span class="foto ampliable" style="flex:${f.r.toFixed(3)} 1 calc(${f.r.toFixed(3)} * 11rem)">${f.t}</span>`).join('')}</div>`;
  }
  return '';
}
const bloques = async (l, t) => { const h = (await Promise.all((l || []).map(b => bloque(b, t)))).join('\n'); return h && `<div class="medios">${h}</div>`; };
const columna = (t, marca) => {
  if (!t) return '';
  const et = `<i class="idioma">(${marca})</i>`;
  const h = md(t);
  return `<div class="texto"><hr>${h.startsWith('<p>') ? h.replace('<p>', `<p>${et}`) : `<p>${et}</p>${h}`}</div>`;
};

// ---------- menú ----------
const raton = async ref => {
  const i = ref && await foto(ref); if (!i) return '';
  return `<span class="raton"><img data-src="${i.src(i.anchos.at(-1))}" width="${i.w}" height="${i.h}" alt=""></span>`;
};
const enlaceProyecto = async (p, nombre, conImagen) => `<li><a href="/${esc(p.slug)}">${esc(nombre)}</a>${p.nota_menu ? ' ' + esc(p.nota_menu) : ''}${conImagen ? await raton(p.imagen_raton) : ''}</li>`;
const linea = l => `<li>${l.enlace ? `<a href="${esc(l.enlace)}"${destino(l.enlace)}>${esc(l.pre || '')}${esc(l.texto)}</a>` : esc((l.pre || '') + l.texto)}</li>`;
const seccion = t => `<h2 class="seccion">${esc(t)} ↓</h2>`;
const banda = A.banda_texto ? (() => {
  const t = `${esc(A.banda_texto)} ${A.banda_enlace ? `<a href="${esc(A.banda_enlace)}"${destino(A.banda_enlace)}>${esc(A.banda_enlace_texto)}</a>` : esc(A.banda_enlace_texto)} - `;
  return `<hr><div class="banda"><div class="cinta"><span>- ${t.repeat(4)}</span><span aria-hidden="true" inert>${t.repeat(4)}</span></div></div>`;
})() : '';
const [intro, ...resto] = A.presentacion.split(/\n\s*\n/);
const menu = `<nav id="menu" aria-label="Menu">
<p><a href="/">${esc(A.nombre)}</a>${await raton(A.imagen_nombre)} ${mdLinea(intro)}</p>
${resto.map(r => `<p>${mdLinea(r)}</p>`).join('\n')}
<div class="flecha">↓</div>
${banda}<hr>
<p class="fechas-enlace"><a href="/Live-Dates">&gt;&gt; Live Dates&lt;&lt;</a></p>
${seccion('Projects')}
<ul>${(await Promise.all(P.filter(p => p.en_proyectos).map(p => enlaceProyecto(p, p.nombre_menu || p.titulo, true)))).join('\n')}</ul>
${seccion('Discography')}
<ul>${(await Promise.all(P.filter(p => p.en_discografia).map(p => enlaceProyecto(p, p.nombre_disco || p.nombre_menu || p.titulo, false)))).join('\n')}</ul>
${seccion(A.titulo_lugares)}
<ul>${A.lugares.map(l => linea({ ...l, pre: '>> ' })).join('\n')}</ul>
${seccion('Social Media')}
<ul>${A.redes.map(linea).join('\n')}</ul>
</nav>`;

// ---------- páginas ----------
const huella = createHash('md5').update(await readFile('plantilla/estilo.css')).update(await readFile('plantilla/web.js')).digest('hex').slice(0, 8);
async function pagina({ slug, titulo, descripcion, imagen, color = '#ffffff', clase = '', cuerpo }) {
  const t = titulo ? `${titulo} — ${A.nombre}` : `${A.nombre}, composer and sound artist`;
  const url = dominio + '/' + slug, img = await tarjeta(imagen);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t)}</title>
<meta name="description" content="${esc(descripcion)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(A.nombre)}">
<meta property="og:title" content="${esc(titulo || A.nombre)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${esc(url)}">
${img ? `<meta property="og:image" content="${dominio}${img}">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" href="/favicon.ico">
<link rel="preload" href="/fuentes/dmsans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/estilo.css?${huella}">
<script src="/web.js?${huella}" defer></script>
</head>
<body class="${clase}" style="--fondo:${esc(color)}">
${menu}
<a id="boton-menu" href="/Home" aria-label="Menu"><svg viewBox="0 0 34 34" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="17" cy="17" r="15.5"/><path d="M9 12.5h16M9 17h16M9 21.5h16"/></svg></a>
<main id="contenido">${cuerpo}</main>
</body>
</html>`;
  await writeFile(`${D}/${slug || 'index'}.html`, html);
}

await Promise.all(P.map(async p => pagina({
  slug: p.slug, titulo: p.titulo, color: p.color, clase: 'proyecto',
  descripcion: corta(plano(p.descripcion_google || `${p.subtitulo ? plano(p.subtitulo).replace(/\.?$/, '. ') : ''}${(p.texto_en || p.texto_es || '').split(/\n\n/).map(plano).filter(x => x.length > 60)[0] || ''}`)),
  imagen: p.bloques?.find(b => b.tipo === 'imagen')?.imagen || p.bloques?.find(b => b.tipo === 'galeria')?.imagenes?.[0] || p.bloques_final?.find(b => b.imagen)?.imagen || p.imagen_raton || A.imagen_portada,
  cuerpo: `<h1>${esc(p.titulo)}</h1><hr>
<div class="columnas ficha"><h2>${mdLinea(p.subtitulo)}</h2><h2>${mdLinea(p.creditos)}</h2></div>
${await bloques(p.bloques, p.titulo)}
<div class="columnas">${columna(p.texto_en, 'EN')}${columna(p.texto_es, 'SP')}</div>
${await bloques(p.bloques_final, p.titulo)}`
})));

const portada = await etiqueta(A.imagen_portada, A.nombre, { primera: true, sizes: '(max-width: 767px) 100vw, max(53vw, 150vh)' });
const inicio = { descripcion: A.descripcion_google, imagen: A.imagen_portada, cuerpo: `<h1 class="oculto">${esc(A.nombre)}</h1><a href="${esc(A.enlace_portada || '/')}" aria-label="${esc((A.enlace_portada || '').slice(1))}">${portada}</a>` };
await pagina({ slug: '', clase: 'portada', ...inicio });
await pagina({ slug: 'Home', titulo: 'Menu', clase: 'portada menu-abierto', ...inicio });

const dia = f => f.fecha.slice(0, 10);
const hoy = new Date().toISOString().slice(0, 10);
const fecha = f => `<li data-fecha="${dia(f)}">${esc(f.etiqueta || dia(f).split('-').reverse().join('.'))}. ${f.enlace ? `<a href="${esc(f.enlace)}"${destino(f.enlace)}>${mdLinea(f.texto)}</a>` : mdLinea(f.texto)}</li>`;
const lista = fechas.filter(f => f.fecha && f.texto).sort((a, b) => dia(a) < dia(b) ? 1 : -1);
await pagina({
  slug: 'Live-Dates', titulo: 'Live Dates', clase: 'fechas', imagen: A.imagen_portada, descripcion: `Upcoming and past concerts, performances and premieres by ${A.nombre}.`,
  cuerpo: `<h1>Next</h1><ul id="proximas">${lista.filter(f => dia(f) >= hoy).reverse().map(fecha).join('\n')}</ul>
<div class="pasadas"><h2>Past</h2><ul id="pasadas">${lista.filter(f => dia(f) < hoy).map(fecha).join('\n')}</ul></div>`
});
await pagina({ slug: '404', titulo: 'Not found', clase: 'fechas', descripcion: '', imagen: '', cuerpo: '<h1>This page does not exist.</h1><p><a href="/">Back to the beginning</a></p>' });

// ---------- ficheros sueltos ----------
await Promise.all(['estilo.css', 'web.js', 'favicon.ico', 'fuentes'].map(f => cp('plantilla/' + f, `${D}/${f}`, { recursive: true })));
if (existsSync(C + '/archivos')) await cp(C + '/archivos', D + '/archivos', { recursive: true });
await writeFile(D + '/_redirects', '/Home-Image / 301\n/Pages / 301\n');
await writeFile(D + '/robots.txt', `User-agent: *\nDisallow: /admin/\nSitemap: ${dominio}/sitemap.xml\n`);
await writeFile(D + '/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', 'Live-Dates', ...P.map(p => p.slug)].map(s => `<url><loc>${dominio}/${s}</loc></url>`).join('\n')}\n</urlset>\n`);

// ---------- panel de edición (solo si la web se publica desde GitHub) ----------
const repo = (process.env.REPOSITORY_URL || '').match(/github\.com[/:]([^/]+\/[^/.]+)/)?.[1];
if (repo) {
  await cp('plantilla/admin', D + '/admin', { recursive: true });
  const y = await readFile('plantilla/admin/config.yml', 'utf8');
  await writeFile(D + '/admin/config.yml', y.replace('__REPO__', repo).replace('__RAMA__', process.env.BRANCH || 'main'));
}
// Permite comprobar qué versión está publicada
await writeFile(D + '/version.txt', (process.env.COMMIT_REF || 'local') + '\n');
console.log(`Listo: ${P.length} proyectos, ${lista.length} fechas, ${cache.size} imágenes${repo ? ', panel en /admin' : ''}.`);
