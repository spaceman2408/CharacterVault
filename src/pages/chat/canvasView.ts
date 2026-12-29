export interface Size {
  width: number;
  height: number;
}

export interface Area extends Size {
  x: number;
  y: number;
}

/** Where the canvas is: its top left corner on screen, and its scale. */
export interface CanvasView {
  x: number;
  y: number;
  scale: number;
}

const MAX_SCALE = 1.5;
const MIN_SCALE = 0.25;
const MARGIN = 24;
/** How much of the content always stays on screen. */
const KEEP = 80;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function fitScale(screen: Size, content: Size): number {
  return Math.min(1, (screen.width - MARGIN * 2) / content.width, (screen.height - MARGIN * 2) / content.height);
}

export function keepOnScreen(view: CanvasView, screen: Size, content: Size): CanvasView {
  const along = (at: number, length: number, room: number) => {
    const keep = Math.min(KEEP, length, room);
    return clamp(at, keep - length, room - keep);
  };
  return {
    ...view,
    x: along(view.x, content.width * view.scale, screen.width),
    y: along(view.y, content.height * view.scale, screen.height),
  };
}

/** Zooms while the spot at `x`, `y` on screen stays where it is. */
export function zoomAt(view: CanvasView, x: number, y: number, factor: number, screen: Size, content: Size): CanvasView {
  const scale = clamp(view.scale * factor, Math.min(MIN_SCALE, fitScale(screen, content)), MAX_SCALE);
  const change = scale / view.scale;
  return { scale, x: x - (x - view.x) * change, y: y - (y - view.y) * change };
}

export function centerOn(area: Area, screen: Size, scale: number): CanvasView {
  return {
    scale,
    x: screen.width / 2 - (area.x + area.width / 2) * scale,
    y: screen.height / 2 - (area.y + area.height / 2) * scale,
  };
}

export function fitAll(screen: Size, content: Size): CanvasView {
  return centerOn({ x: 0, y: 0, ...content }, screen, fitScale(screen, content));
}

/** The smallest move that brings all of an area on screen; its top left wins when it is too big. */
export function showArea(view: CanvasView, area: Area, screen: Size): CanvasView {
  const along = (at: number, start: number, length: number, room: number) => {
    const from = at + start * view.scale;
    const to = from + length * view.scale;
    if (from < MARGIN || to - from > room - MARGIN * 2) return at + MARGIN - from;
    return to > room - MARGIN ? at + room - MARGIN - to : at;
  };
  return {
    ...view,
    x: along(view.x, area.x, area.width, screen.width),
    y: along(view.y, area.y, area.height, screen.height),
  };
}
