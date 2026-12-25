const PHONE = 640;
const KEYBOARD = 120;
const LARGEST_GAP = 200;

/**
 * iPhone Safari leaves `dvh` alone when the keyboard opens and slides the page up instead,
 * sometimes past its end by the height of its own toolbar. Full-height views (`h-dvh`) grow by
 * `--keyboard-gap` so the text box stays on the keyboard.
 */
export function watchKeyboardGap(): void {
  const view = window.visualViewport;
  if (!view) return;
  const page = document.documentElement;
  let gap = 0;
  let frame = 0;

  const measure = () => {
    frame = 0;
    const typing = window.innerWidth < PHONE && view.scale <= 1.01 && view.height < page.getBoundingClientRect().height - KEYBOARD;
    const surface = typing ? document.activeElement?.closest('.h-dvh') : null;
    const missing = surface ? view.offsetTop + view.height - (surface.getBoundingClientRect().bottom - gap) : 0;
    const next = Math.round(Math.min(LARGEST_GAP, Math.max(0, missing)));
    if (next === gap) return;
    gap = next;
    if (gap) page.style.setProperty('--keyboard-gap', `${gap}px`);
    else page.style.removeProperty('--keyboard-gap');
  };
  const update = () => {
    frame ||= requestAnimationFrame(measure);
  };

  view.addEventListener('resize', update);
  view.addEventListener('scroll', update);
  document.addEventListener('focusin', update);
  document.addEventListener('focusout', update);
}
