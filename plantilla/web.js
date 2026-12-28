(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ruta = u => decodeURIComponent(u.pathname).replace(/\.html$|\/$/g, '').toLowerCase();

  // Fechas: lo que ya ha pasado baja solo a "Past"
  function fechas() {
    const prox = $('#proximas'), pas = $('#pasadas'); if (!prox) return;
    const d = new Date(), hoy = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    $$('li', prox).filter(l => l.dataset.fecha < hoy).forEach(l => pas.prepend(l));
  }
  function marca() {
    $$('#menu li a, .fechas-enlace a').forEach(a => a.classList.toggle('activo', a.host === location.host && !a.textContent.startsWith('>> M') && ruta(a) === ruta(location)));
  }
  function listo() { fechas(); marca(); }
  listo();

  // Imágenes del ratón: se cargan cuando la página ya está lista
  if (matchMedia('(hover:hover) and (min-width:768px)').matches) {
    const carga = i => { if (i.dataset.src) { i.src = i.dataset.src; delete i.dataset.src; } };
    $$('#menu a').forEach(a => { const i = a.nextElementSibling?.matches('.raton') && $('img', a.nextElementSibling); if (i) ['pointerenter', 'focus'].forEach(e => a.addEventListener(e, () => carga(i))); });
    $('#menu').addEventListener('pointerenter', () => $$('.raton img').forEach(carga), { once: true });
  }

  // Al cambiar de página solo cambia el contenido: el menú no se mueve
  let turno = 0;
  async function ir(url, atras) {
    const t = ++turno;
    try {
      const r = await fetch(url); if (!r.ok) throw 0;
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      if (t !== turno) return;
      if (!$('#contenido', doc)) throw 0;
      if (!atras) history.pushState(null, '', url);
      document.title = doc.title;
      document.body.className = doc.body.className;
      document.body.style.cssText = doc.body.style.cssText;
      $('#contenido').replaceWith(document.adoptNode($('#contenido', doc)));
      if (!atras) scrollTo(0, 0);
      listo();
    } catch { location.href = url; }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (!a || a.target || a.host !== location.host || a.protocol !== location.protocol || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (/\.\w+$/.test(a.pathname) || a.pathname.startsWith('/admin')) return;
    e.preventDefault(); if (a.href !== location.href) ir(a.href);
  });
  addEventListener('popstate', () => ir(location.href, true));

  // Ampliar fotos
  let visor, fotos = [], n = 0;
  const pon = k => { n = (k + fotos.length) % fotos.length; $("img", visor).src = fotos[n].src; $('img', visor).alt = fotos[n].alt; };
  document.addEventListener('click', e => {
    const f = e.target.closest('.ampliable img'); if (!f) return;
    if (!visor) {
      visor = document.createElement('dialog'); visor.id = 'visor';
      visor.innerHTML = '<img alt=""><button class="ant" aria-label="Previous">←</button><button class="sig" aria-label="Next">→</button>';
      document.body.append(visor);
      visor.addEventListener('click', ev => ev.target.matches('.ant') ? pon(n - 1) : ev.target.matches('.sig') ? pon(n + 1) : visor.close());
      visor.addEventListener('keydown', ev => { if (ev.key === 'ArrowLeft') pon(n - 1); if (ev.key === 'ArrowRight') pon(n + 1); });
    }
    visor.style.setProperty('--fondo-visor', getComputedStyle(document.body).backgroundColor);
    fotos = $$('.ampliable img'); visor.showModal(); pon(fotos.indexOf(f));
  });
})();
