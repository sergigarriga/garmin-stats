// Que la web se porte como una app en el móvil.
//
// 1. Zoom: solo si se pide, con dos dedos (quien ve poco lo necesita). El que salta sin querer, al escribir o con un doble toque,
//    lo evita index.html (campos de 16 px y `touch-action`). Ampliada, la cabecera y el chat se quedan donde están.
// 2. Teclado: en iOS el teclado no encoge la página, solo la parte visible (visualViewport).
//    Publicamos su tamaño y posición en variables CSS para que la cabecera y el chat se queden
//    pegados a lo que ves:
//      --vv-h    alto visible (px)
//      --vv-top  cuánto ha desplazado iOS la vista para enseñar el campo (px)
//      --no-kb   1 sin teclado, 0 con teclado (para quitar márgenes de la zona segura)
//    y `<html data-kb="1">` mientras el teclado está abierto.
// 3. `<html data-modal="1">` mientras hay un diálogo abierto, para que la cabecera no asome por encima.

const KB_MIN = 120; // menos que esto es la barra del navegador, no un teclado

function isTextField(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el instanceof HTMLInputElement) {
    return !el.readOnly && !['button', 'checkbox', 'radio', 'range', 'file', 'submit', 'reset', 'color', 'image'].includes(el.type);
  }
  return (el as HTMLElement).isContentEditable === true;
}

export function setupViewport() {
  const root = document.documentElement;

  // Alto de referencia sin teclado: el mayor visto con este ancho (cambia al girar el móvil).
  let width = window.innerWidth;
  let full = window.innerHeight;
  const vv = window.visualViewport;

  const update = () => {
    if (window.innerWidth !== width) { width = window.innerWidth; full = window.innerHeight; }
    const zoomed = (vv?.scale ?? 1) > 1.01;
    const h = vv ? vv.height * vv.scale : window.innerHeight;  // ampliada se ve menos trozo, pero la pantalla es la misma
    const top = zoomed ? 0 : vv?.offsetTop ?? 0;
    if (!isTextField(document.activeElement)) full = Math.max(full, window.innerHeight, h);
    // iOS: innerHeight no cambia y baja el visible. Android (resizes-content): baja todo.
    const kb = isTextField(document.activeElement) && full - h > KB_MIN;
    root.style.setProperty('--vv-h', `${Math.round(h)}px`);
    root.style.setProperty('--vv-top', `${Math.round(top)}px`);
    root.style.setProperty('--no-kb', kb ? '0' : '1');
    if ((root.dataset.kb === '1') !== kb) root.dataset.kb = kb ? '1' : '0';
  };

  // Al abrir o recargar se empieza siempre arriba: el navegador no recoloca la página por su cuenta.
  try { window.history.scrollRestoration = 'manual'; } catch { /* navegador antiguo */ }
  window.scrollTo(0, 0);

  // `<html data-modal="1">` mientras hay un diálogo o el chat abiertos (MUI bloquea el scroll del body).
  const modal = () => { const on = document.body.style.overflow === 'hidden'; if ((root.dataset.modal === '1') !== on) root.dataset.modal = on ? '1' : '0'; };
  new MutationObserver(modal).observe(document.body, { attributes: true, attributeFilter: ['style'] });
  modal();

  update();
  vv?.addEventListener('resize', update);
  vv?.addEventListener('scroll', update);
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', () => setTimeout(update, 300));
  document.addEventListener('focusin', update);
  document.addEventListener('focusout', () => {
    update();
    // Al cerrar el teclado iOS a veces deja la página desplazada o con huecos: se recoloca.
    setTimeout(() => {
      update();
      if (!isTextField(document.activeElement) && (vv?.scale ?? 1) <= 1.01 && (vv?.offsetTop ?? 0) > 0) window.scrollTo(window.scrollX, window.scrollY);
    }, 250);
  });
}
