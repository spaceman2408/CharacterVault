/** Makes a text box as tall as its text, without moving the chat. */
export function fitTextBox(el: HTMLTextAreaElement | null): void {
  const box = el?.parentElement;
  if (!el || !box) return;
  // Measuring collapses the text box; holding its parent open keeps the chat from getting shorter and scrolling.
  box.style.minHeight = '1000000px';
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
  box.style.minHeight = '';
}
