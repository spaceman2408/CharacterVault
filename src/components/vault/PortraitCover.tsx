import { CoverArt } from './CoverArt';
import { pickCover, type CoverPalette } from './coverPalettes';

type SceneProps = { p: CoverPalette };

const MOON = { y: 168, r: 88 };
const PAPER = '#fff3d6';

function Shoulders({ fill }: { fill: string }) {
  return <path d="M30 400c0-84 46-122 120-122s120 38 120 122z" fill={fill} />;
}

function Knight({ p }: SceneProps) {
  return (
    <>
      <path d="M152 118q-14-46 34-60 44-10 66 36-30-14-52 4-20 16-48 20z" fill={p.cover} />
      <Shoulders fill={p.near} />
      <path d="M30 372q-4-70 62-76 24 34 14 104H30zM270 372q4-70-62-76-24 34-14 104h76z" fill={p.mid} />
      <path d="M106 262h88l12 40q-56 34-112 0z" fill={p.mid} />
      <path d="M94 176a56 62 0 0 1 112 0v54q-10 40-56 54-46-14-56-54z" fill={p.far} />
      <path d="M150 114a56 62 0 0 1 56 62v54q-10 40-56 54z" fill={p.mid} />
      <path d="M102 184h96v18h-40v44h-16v-44h-40z" fill={p.near} />
      <path d="M114 190h22v6h-22zM164 190h22v6h-22z" fill={p.light} />
      <path d="M116 226h.1M116 240h.1M128 234h.1M184 226h.1M184 240h.1M172 234h.1" stroke={p.near} strokeWidth="6" strokeLinecap="round" />
      <path d="M150 334l22 8v20q-4 18-22 26-18-8-22-26v-20z" fill={p.light} />
    </>
  );
}

function Wanderer({ p }: SceneProps) {
  return (
    <>
      <Shoulders fill={p.mid} />
      <path d="M150 292l-34 108h68z" fill={p.near} />
      <path d="M150 86q-78 44-72 136 2 50 30 80h84q28-30 30-80 6-92-72-136z" fill={p.mid} />
      <path d="M150 86q78 44 72 136-2 50-30 80h-18q34-60 24-116-10-52-48-100z" fill={p.far} />
      <path d="M150 132q-48 32-44 92 4 44 44 64 40-20 44-64 4-60-44-92z" fill={p.near} />
      <path d="M120 206l22 9q-4 9-12 8-8-3-10-17zM180 206l-22 9q4 9 12 8 8-3 10-17z" fill={p.light} />
      <circle cx="150" cy="304" r="14" fill={p.cover} />
      <circle cx="150" cy="304" r="6" fill={p.light} />
    </>
  );
}

function Sage({ p }: SceneProps) {
  return (
    <>
      <Shoulders fill={p.near} />
      <path d="M96 160h108q12 70-6 134h-96q-18-64-6-134z" fill={p.mid} />
      <path d="M110 160h80v50q-6 34-40 38-34-4-40-38z" fill={p.far} />
      <path d="M130 188h.1M170 188h.1" stroke={p.near} strokeWidth="9" strokeLinecap="round" />
      <path d="M106 204q20 4 44-2 24 6 44 2 8 78-44 142-52-64-44-142z" fill={PAPER} />
      <path d="M136 218q14 8 28 0" fill="none" stroke={p.near} strokeWidth="4" strokeLinecap="round" />
      <path d="M96 160q34-34 42-98 6-24 42-14-18 8-14 26 8 54 38 86z" fill={p.near} />
      <path d="M96 160q12-12 21-28 35 10 71 0 7 16 16 28z" fill={p.cover} />
      <ellipse cx="150" cy="164" rx="104" ry="17" fill={p.near} />
      <path d="M150 88l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill={p.light} />
    </>
  );
}

function Royal({ p }: SceneProps) {
  return (
    <>
      <path d="M92 156q0-42 58-42t58 42q2 90 24 146H68q22-56 24-146z" fill={p.near} />
      <Shoulders fill={p.cover} />
      <path d="M132 232h36v54q-18 16-36 0z" fill={p.mid} />
      <path d="M108 146h84v44q-4 46-42 58-38-12-42-58z" fill={p.far} />
      <path d="M104 178q2-38 46-42 44 4 46 42 8-20 2-44H102q-6 24 2 44z" fill={p.near} />
      <path d="M122 190q8 7 16 0M162 190q8 7 16 0M140 220q10 7 20 0" fill="none" stroke={p.near} strokeWidth="5" strokeLinecap="round" />
      <path d="M98 142l-8-58 32 26 28-40 28 40 32-26-8 58q-52-14-104 0z" fill={p.light} />
      <circle cx="150" cy="114" r="7" fill={p.cover} /><circle cx="118" cy="122" r="4.5" fill={p.cover} /><circle cx="182" cy="122" r="4.5" fill={p.cover} />
      <path d="M78 296q72 52 144 0l20 26q-92 66-184 0z" fill={PAPER} />
      <path d="M92 324h.1M122 338h.1M178 338h.1M208 324h.1" stroke={p.near} strokeWidth="7" strokeLinecap="round" />
      <circle cx="150" cy="346" r="11" fill={p.light} />
    </>
  );
}

function Face({ p }: SceneProps) {
  return (
    <>
      <path d="M130 226h40v44q-20 18-40 0z" fill={p.mid} />
      <path d="M106 158q0-50 44-50t44 50v30q-4 44-44 56-40-12-44-56z" fill={p.far} />
      <path d="M131 184h.1M169 184h.1" stroke={p.near} strokeWidth="9" strokeLinecap="round" />
      <path d="M138 212q12 9 24 0" fill="none" stroke={p.near} strokeWidth="5" strokeLinecap="round" />
    </>
  );
}

function Torso({ fill }: { fill: string }) {
  return <path d="M30 400c0-96 46-136 120-136s120 40 120 136z" fill={fill} />;
}

function Collar({ p }: SceneProps) {
  return <path d="M116 270q34 30 68 0" fill="none" stroke={p.light} strokeWidth="9" strokeLinecap="round" />;
}

function ShortHair({ p }: SceneProps) {
  return (
    <>
      <Torso fill={p.near} />
      <Face p={p} />
      <path d="M100 176q-14-84 48-86 62-4 52 86-8-8-10-30-40 4-60-16-12 18-20 20-4 14-10 26z" fill={p.near} />
      <Collar p={p} />
    </>
  );
}

function LongHair({ p }: SceneProps) {
  return (
    <>
      <path d="M90 166q-4-80 60-80t60 80q0 80 22 140H68q22-60 22-140z" fill={p.near} />
      <Torso fill={p.cover} />
      <Face p={p} />
      <path d="M102 176q-4-70 48-74 52 4 48 74-34-10-46-42-14 32-50 42z" fill={p.near} />
      <Collar p={p} />
    </>
  );
}

function BunHair({ p }: SceneProps) {
  return (
    <>
      <circle cx="150" cy="78" r="27" fill={p.near} />
      <Torso fill={p.mid} />
      <Face p={p} />
      <path d="M100 172q-6-74 50-74t50 74q-12-36-50-40-38 4-50 40z" fill={p.near} />
      <path d="M128 98q22 10 44 0" fill="none" stroke={p.light} strokeWidth="6" strokeLinecap="round" />
      <Collar p={p} />
    </>
  );
}

function CurlyHair({ p }: SceneProps) {
  return (
    <>
      <g fill={p.near}>
        <circle cx="150" cy="104" r="38" /><circle cx="112" cy="122" r="28" /><circle cx="188" cy="122" r="28" />
        <circle cx="98" cy="156" r="24" /><circle cx="202" cy="156" r="24" /><circle cx="102" cy="190" r="20" /><circle cx="198" cy="190" r="20" />
      </g>
      <Torso fill={p.cover} />
      <Face p={p} />
      <g fill={p.near}>
        <circle cx="122" cy="126" r="20" /><circle cx="150" cy="118" r="22" /><circle cx="178" cy="126" r="20" />
      </g>
      <Collar p={p} />
    </>
  );
}

const CHARACTERS = [Knight, Wanderer, Sage, Royal];
const PERSONAS = [ShortHair, LongHair, BunHair, CurlyHair];

/** Stands in for a character or persona without a picture. */
export function PortraitCover({
  id,
  kind,
  small = false,
}: {
  id: string;
  kind: 'character' | 'persona';
  small?: boolean;
}): React.ReactElement {
  const { Scene, palette } = pickCover(id, kind === 'character' ? CHARACTERS : PERSONAS);
  return (
    <CoverArt palette={palette} moon={MOON} crop={small ? '54 70 192 192' : undefined}>
      <Scene p={palette} />
    </CoverArt>
  );
}
