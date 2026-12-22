const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

$('#year').textContent = String(new Date().getFullYear());

/* Header */

const header = $('#site-header');
const menuButton = $('#menu-button');
const setMenu = (open) => {
  header.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
};
const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 12);

window.addEventListener('scroll', onScroll, { passive: true });
onScroll();
menuButton.addEventListener('click', () => setMenu(!header.classList.contains('menu-open')));
$('#site-nav').addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && header.classList.contains('menu-open')) {
    setMenu(false);
    menuButton.focus();
  }
});

/* Hero wheel */

const LINES = {
  companion: 'Carries your cards to SillyTavern and back.',
  fen: '“Quiet. You walk like a wedding.”',
  orrin: '“We’re closed. It’s a lighthouse. Go away.”',
  knight: '“I swore an oath to this door. You may knock.”',
  queen: '“Sit. The poison is only in the other cup.”',
  saltmere: 'Harbors, guilds and smugglers. One world for the whole cast.',
  wren: 'This one is you. Pick who you are in every chat.',
};
const hero = $('#top');
const wheel = $('#wheel');
const cards = $$('.card', wheel);
let current = cards.findIndex((card) => card.getAttribute('aria-pressed') === 'true');

const turnTo = (index) => {
  const count = cards.length;
  const half = Math.floor(count / 2);
  current = (index + count) % count;
  cards.forEach((card, i) => {
    const offset = ((i - current + half + count) % count) - half;
    const before = Number(card.style.getPropertyValue('--o'));
    // A card that wraps to the other end would otherwise slide across the whole fan.
    card.classList.toggle('wrapping', Math.abs(offset - before) > half);
    card.style.setProperty('--o', String(offset));
    card.setAttribute('aria-pressed', String(offset === 0));
  });
  const { sky } = cards[current].dataset;
  hero.dataset.sky = sky;
  $('#wheel-text').textContent = LINES[sky];
};

cards.forEach((card, i) => card.addEventListener('click', () => turnTo(i)));
$('#wheel-prev').addEventListener('click', () => turnTo(current - 1));
$('#wheel-next').addEventListener('click', () => turnTo(current + 1));
wheel.addEventListener('keydown', (event) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step) return;
  event.preventDefault();
  turnTo(current + step);
  if (event.target.closest('.card')) cards[current].focus({ preventScroll: true });
});

let touchStart = null;
wheel.addEventListener('touchstart', (event) => { touchStart = event.touches[0]; }, { passive: true });
wheel.addEventListener('touchend', (event) => {
  if (!touchStart) return;
  const dx = event.changedTouches[0].clientX - touchStart.clientX;
  const dy = event.changedTouches[0].clientY - touchStart.clientY;
  touchStart = null;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) turnTo(current + (dx < 0 ? 1 : -1));
}, { passive: true });

/* Creation Studio */

const studio = $('#studio');
let studioRun = 0;
$('#studio-go').addEventListener('click', async () => {
  const run = ++studioRun;
  const rows = $$('dl > div', studio);
  studio.classList.add('working');
  rows.forEach((row) => row.classList.remove('written'));
  for (const row of rows) {
    if (!reducedMotion) await new Promise((resolve) => setTimeout(resolve, 520));
    if (run !== studioRun) return;
    row.classList.add('written');
  }
  studio.classList.remove('working');
  $('#studio-go').textContent = 'Generate again';
});

/* Editor rewrite */

const REWRITES = {
  enhance: 'He keeps the lighthouse alone, counts every ship, and greets visitors with the door half shut.',
  shorten: 'He keeps the light. He hates company.',
  vivid: 'Salt has eaten the hinges and he likes it that way, because the shriek tells him when someone is on the stairs.',
  emotion: 'He says he hates visitors. He still sets out a second cup every night.',
};
const line = $('#editor-line');
const tools = $('#editor-tools');
let kept = line.textContent;

tools.addEventListener('click', (event) => {
  const op = event.target.closest('[data-op]')?.dataset.op;
  if (!op) return;
  const reviewing = op in REWRITES;
  if (op === 'accept') kept = line.textContent;
  line.textContent = reviewing ? REWRITES[op] : kept;
  line.classList.toggle('suggested', reviewing);
  $('[data-set="pick"]', tools).hidden = reviewing;
  $('[data-set="review"]', tools).hidden = !reviewing;
  $('.tool-set:not([hidden]) button', tools).focus({ preventScroll: true });
});

/* Agent review */

const agent = $('#agent');
$('.edit-actions', agent).addEventListener('click', (event) => {
  const choice = event.target.closest('[data-agent]')?.dataset.agent;
  if (!choice) return;
  agent.dataset.review = agent.dataset.review === choice ? '' : choice;
  $$('[data-agent]', agent).forEach((button) => {
    const on = button.dataset.agent === agent.dataset.review;
    button.setAttribute('aria-pressed', String(on));
    button.textContent = { approved: on ? 'Approved' : 'Approve', denied: on ? 'Denied' : 'Deny' }[button.dataset.agent];
  });
});

/* Chat swipes */

const REPLIES = [
  ['He squints at your boots.', '“Mud. On the stairs. Every single one of you.”'],
  ['He lifts the lantern higher.', '“You rowed here? In that? Sit. Before you fall.”'],
  ['He does not move from the door.', '“The light is not a hotel, Wren.”'],
];
let reply = 0;
const swipe = (by) => {
  reply = (reply + by + REPLIES.length) % REPLIES.length;
  const [action, speech] = REPLIES[reply];
  $('#chat-reply em').textContent = action;
  $('#chat-reply q').textContent = speech;
  $('#swipe-count').textContent = `${reply + 1} / ${REPLIES.length}`;
};
$('#swipe-prev').addEventListener('click', () => swipe(-1));
$('#swipe-next').addEventListener('click', () => swipe(1));

/* Recursion map */

const ENTRIES = {
  Storm: { at: [18, 12], wakes: ['Harbor', 'Lighthouse'] },
  Harbor: { at: [27, 47], wakes: ['Guild'] },
  Lighthouse: { at: [70, 23], wakes: ['Orrin'] },
  Orrin: { at: [82, 54], wakes: [] },
  Guild: { at: [47, 73], wakes: ['Smugglers'] },
  Smugglers: { at: [77, 86], wakes: [] },
  Tides: { at: [17, 88], wakes: ['Harbor'] },
};
const map = $('#map');
const wires = [];
const nodes = {};

for (const [name, { at, wakes }] of Object.entries(ENTRIES)) {
  for (const target of wakes) {
    const [x1, y1] = at;
    const [x2, y2] = ENTRIES[target].at;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`);
    $('svg', map).append(path);
    wires.push({ path, from: name });
  }
  const node = document.createElement('button');
  node.type = 'button';
  node.className = 'node';
  node.textContent = name;
  node.style.left = `${at[0]}%`;
  node.style.top = `${at[1]}%`;
  node.setAttribute('aria-pressed', 'false');
  node.addEventListener('click', () => wake(name));
  map.append(node);
  nodes[name] = node;
}

const wake = (start) => {
  const depth = new Map([[start, 0]]);
  for (const [name, level] of depth) {
    for (const next of ENTRIES[name].wakes) if (!depth.has(next)) depth.set(next, level + 1);
  }
  for (const [name, node] of Object.entries(nodes)) {
    node.classList.toggle('awake', depth.has(name));
    node.style.setProperty('--wave', String(depth.get(name) ?? 0));
    node.setAttribute('aria-pressed', String(name === start));
  }
  for (const { path, from } of wires) {
    path.classList.toggle('awake', depth.has(from));
    path.style.setProperty('--wave', String(depth.get(from) ?? 0));
  }
  const woken = [...depth.keys()].slice(1);
  $('#map-line').textContent = woken.length
    ? `“${start}” also wakes ${new Intl.ListFormat('en').format(woken)}.`
    : `“${start}” wakes nothing else.`;
};
wake('Storm');

/* Companion transfer */

$$('.parcel').forEach((parcel) => {
  const label = () => {
    const place = parcel.classList.contains('sent') ? 'your vault' : 'SillyTavern';
    parcel.setAttribute('aria-label', `Send ${parcel.dataset.name} to ${place}`);
  };
  label();
  parcel.addEventListener('click', () => {
    const sent = parcel.classList.toggle('sent');
    $('#transfer-status').textContent = `${parcel.dataset.name} is now in ${sent ? 'SillyTavern' : 'your vault'}.`;
    label();
  });
});

/* Themes. Colors match src/themes in the app. */

const THEMES = [
  ['light', 'Light', '#f7f5fb', '#7c3aed'],
  ['paper', 'Paper', '#f4ecdc', '#853d13'],
  ['pastel', 'Pastel', '#fceef4', '#9c3465'],
  ['sky', 'Sky', '#eaf3fa', '#0b5f94'],
  ['dark', 'Dark', '#1e1e1e', '#007acc'],
  ['black', 'Black', '#000000', '#7cb7ff'],
  ['violet', 'Violet', '#150f24', '#b794f6'],
  ['forest', 'Forest', '#101a14', '#7fcf95'],
  ['ember', 'Ember', '#1b1310', '#ff9b5e'],
  ['contrast', 'High contrast', '#000000', '#ffe500'],
];
const themes = $('#themes');
const shot = $('#themes-shot');
let wantedTheme = '';

const showTheme = ([id, label, bg]) => {
  wantedTheme = id;
  $$('button', $('#swatches')).forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.theme === id)));
  const next = new Image();
  next.onload = () => {
    if (wantedTheme !== id) return;
    shot.src = next.src;
    shot.alt = `The CharacterVault library in the ${label} theme`;
    themes.style.setProperty('--room', bg);
    themes.dataset.mode = ['light', 'paper', 'pastel', 'sky'].includes(id) ? 'light' : 'dark';
  };
  next.src = `assets/themes/${id}.webp`;
};

for (const theme of THEMES) {
  const [id, label, bg, accent] = theme;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'swatch';
  button.dataset.theme = id;
  button.style.setProperty('--bg', bg);
  button.style.setProperty('--accent', accent);
  button.setAttribute('aria-pressed', String(id === 'violet'));
  button.innerHTML = `<i></i>${label}`;
  button.addEventListener('click', () => showTheme(theme));
  $('#swatches').append(button);
}

/* Copy the self-host commands */

const copyButton = $('#host-copy');
copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#host-code').textContent.trim());
    copyButton.textContent = 'Copied';
  } catch {
    window.getSelection().selectAllChildren($('#host-code'));
    copyButton.textContent = 'Selected';
  }
  setTimeout(() => { copyButton.textContent = 'Copy'; }, 1800);
});
