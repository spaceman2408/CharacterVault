const PALETTES = [
  { top: '#1b1747', low: '#6d4bd1', glow: '#f6dfb0', far: '#5a3fb0', mid: '#3d2c86', near: '#271c5c', light: '#ffd98a', cover: '#e0a03a' },
  { top: '#06283a', low: '#1f8a8a', glow: '#d9f7e8', far: '#1d7577', mid: '#115457', near: '#0a3a40', light: '#ffe08a', cover: '#d9694c' },
  { top: '#2e1026', low: '#d0563f', glow: '#ffe2a8', far: '#a63d42', mid: '#752a3c', near: '#471a2e', light: '#ffd27a', cover: '#2f73b5' },
  { top: '#0d2a20', low: '#5c9b5a', glow: '#f4efb8', far: '#3f7d4e', mid: '#285c3e', near: '#163d2b', light: '#ffe28a', cover: '#a8503a' },
  { top: '#0a1836', low: '#2f6fc4', glow: '#e4efff', far: '#2b5da3', mid: '#1d4178', near: '#122a52', light: '#ffd98a', cover: '#8257e0' },
  { top: '#35123f', low: '#d46a9a', glow: '#ffe6dc', far: '#a84c85', mid: '#74346a', near: '#481f4a', light: '#ffe08a', cover: '#2a8f86' },
];

type Palette = (typeof PALETTES)[number];

function Castle({ p }: { p: Palette }) {
  return (
    <>
      <path d="M48 262 98 168l28 42 46-76 40 66 18-24 28 86z" fill={p.far} />
      <path d="m172 134 15 25-13 9-9-7-9 0zM98 168l11 17-10 5-12-1z" fill={p.glow} opacity=".55" />
      <path d="M96 264v-62h20v18h16v-48h36v48h16v-18h20v62z" fill={p.near} />
      <path d="M90 202l16-34 16 34zM126 172l24-50 24 50zM178 202l16-34 16 34z" fill={p.mid} />
      <path d="M150 122V98l20 7-20 8" fill={p.cover} stroke={p.light} strokeWidth="2" strokeLinejoin="round" />
      <path d="M139 264v-20a11 11 0 0 1 22 0v20zM146 184h8v15h-8zM103 210h6v11h-6zM191 210h6v11h-6zM122 232h6v9h-6zM172 232h6v9h-6z" fill={p.light} />
      <path d="M58 266q42-24 92-10 52-14 92 10-46 10-92 4-46 6-92-4z" fill={p.near} />
    </>
  );
}

const pine = (x: number, y: number, s: number) =>
  `M${x} ${y - 92 * s}l${20 * s} ${36 * s}h${-9 * s}l${17 * s} ${28 * s}h${-24 * s}v${28 * s}h${-8 * s}v${-28 * s}h${-24 * s}l${17 * s} ${-28 * s}h${-9 * s}z`;

function Forest({ p }: { p: Palette }) {
  return (
    <>
      <path d="M46 262q30-70 74-62 28-44 66-6 48 2 70 68z" fill={p.far} />
      <path d={pine(78, 258, 0.95) + pine(118, 252, 1.2) + pine(184, 252, 1.3) + pine(224, 258, 0.9)} fill={p.mid} />
      <path d={pine(98, 266, 1) + pine(206, 266, 1.05)} fill={p.near} />
      <path d="M134 264v-26h34v26z" fill={p.near} />
      <path d="m127 241 24-23 24 23z" fill={p.cover} />
      <path d="M146 264v-14h10v14z" fill={p.light} />
      <path d="M58 266q42-22 92-6 52-16 92 6-46 10-92 4-46 6-92-4z" fill={p.near} />
      <g fill={p.light}>
        <circle cx="66" cy="196" r="2.5" /><circle cx="140" cy="198" r="2" /><circle cx="160" cy="176" r="2.5" />
        <circle cx="236" cy="190" r="2" /><circle cx="122" cy="150" r="2" /><circle cx="204" cy="146" r="2.5" />
      </g>
    </>
  );
}

function Voyage({ p }: { p: Palette }) {
  return (
    <>
      <path d="M46 246q26-46 54-26 14-20 34 26zM196 246q18-34 34-18 12-6 26 18z" fill={p.far} />
      <path d="M58 262q-10-16 0-24 12-10 26 0t33 0 33 0 33 0 33 0 26 0q10 8 0 24z" fill={p.mid} />
      <path d="M150 112v116" stroke={p.near} strokeWidth="5" strokeLinecap="round" />
      <path d="M156 122q46 26 40 88-20-9-40-5z" fill="#fff6e3" />
      <path d="M144 134q-36 24-38 72 20-6 38-2z" fill="#f0dfc0" />
      <path d="M150 112V96l22 8-22 8" fill={p.cover} />
      <path d="M94 218h112q-6 34-30 36h-52q-24-2-30-36z" fill={p.near} />
      <path d="M94 218h112l-2 9H96z" fill={p.cover} />
      <path d="M126 238h.1M150 238h.1M174 238h.1" stroke={p.light} strokeWidth="8" strokeLinecap="round" />
      <path d="M54 262q8-16 30-8 17 8 33 0t33 0 33 0 33 0q22-8 30 8-44 12-96 6-52 6-96-6z" fill={p.near} />
    </>
  );
}

function Spires({ p }: { p: Palette }) {
  return (
    <>
      <ellipse cx="150" cy="135" rx="84" ry="17" fill="none" stroke={p.light} strokeWidth="5" transform="rotate(-16 150 135)" />
      <circle cx="150" cy="135" r="52" fill={p.glow} />
      <path d="M66 135a84 17 0 0 0 168 0" fill="none" stroke={p.light} strokeWidth="5" transform="rotate(-16 150 135)" />
      <path d="M56 264v-46l12-12 12 12v46zM216 264v-58l12-14 12 14v58zM116 264v-74l11-16 11 16v74z" fill={p.far} />
      <path d="M82 264v-78q0-14 13-26 13 12 13 26v78zM190 264v-66q0-12 12-22 12 10 12 22v66z" fill={p.mid} />
      <path d="M132 264v-68q0-22 18-46 18 24 18 46v68z" fill={p.near} />
      <path d="M150 150v-20" stroke={p.near} strokeWidth="4" strokeLinecap="round" />
      <path d="M108 226q21 14 42 0t42 0" fill="none" stroke={p.near} strokeWidth="6" />
      <g fill={p.light}>
        <circle cx="150" cy="196" r="7" />
        <path d="M145 214h10v5h-10zM145 226h10v5h-10zM145 238h10v5h-10zM92 190h6v12h-6zM92 210h6v12h-6zM199 200h6v10h-6zM199 218h6v10h-6zM65 224h6v8h-6zM225 214h6v8h-6z" />
      </g>
      <path d="M58 266q42-20 92-8 52-12 92 8-46 10-92 4-46 6-92-4z" fill={p.near} />
    </>
  );
}

const SCENES = [Castle, Forest, Voyage, Spires];

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return (value ^ (value >>> 15)) >>> 0;
}

/** Lorebooks have no image of their own, so each gets a scene and colors picked from its id. */
export function LorebookCover({ id }: { id: string }): React.ReactElement {
  const pick = hash(id) % (SCENES.length * PALETTES.length);
  const Scene = SCENES[pick % SCENES.length];
  const index = Math.floor(pick / SCENES.length);
  const p = PALETTES[index];
  const sky = `lorebook-sky-${index}`;

  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"
      className="absolute inset-0 size-full transition-transform duration-500 ease-out group-hover:scale-105">
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.top} />
          <stop offset=".72" stopColor={p.low} />
          <stop offset="1" stopColor={p.near} />
        </linearGradient>
      </defs>
      <rect width="300" height="400" fill={`url(#${sky})`} />
      <g transform="translate(0 -24)">
        <g fill={p.glow}>
          <circle cx="150" cy="135" r="128" opacity=".09" />
          <circle cx="150" cy="135" r="88" opacity=".14" />
          <circle cx="150" cy="135" r="52" opacity=".9" />
          <path d="M40 62l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM256 82l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5 7-2.5z" />
          <circle cx="86" cy="34" r="2" /><circle cx="214" cy="38" r="2.5" /><circle cx="272" cy="150" r="2" />
          <circle cx="26" cy="138" r="2.5" /><circle cx="66" cy="112" r="1.5" /><circle cx="238" cy="128" r="1.5" />
        </g>
        <ellipse cx="150" cy="330" rx="136" ry="16" fill={p.near} opacity=".7" />
        <path d="M44 250 12 304v14q72-22 138 6 66-28 138-6v-14l-32-54z" fill={p.cover} />
        <path d="M22 296q66-20 128 4 62-24 128-4v13q-66-20-128 5-62-25-128-5z" fill="#d9c49c" />
        <path d="M52 252q52-16 98 4 46-20 98-4l30 44q-66-20-128 4-62-24-128-4z" fill="#fff3d6" />
        <path d="M150 256v44" stroke="#cdb588" strokeWidth="2.5" />
        <path d="M46 282q48-10 88 4M54 271q42-8 80 4M254 282q-48-10-88 4M246 271q-42-8-80 4" fill="none" stroke="#d9c49c" strokeWidth="2.5" strokeLinecap="round" />
        <Scene p={p} />
      </g>
    </svg>
  );
}
