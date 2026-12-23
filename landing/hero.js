(() => {
  const hero = document.querySelector('.hero');
  const places = hero.querySelector('.places');
  const fan = hero.querySelector('.wheel-cards');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  places.append(canvas);

  const scenes = {
    nadia: { color: '#dbf5ff', count: 145, speed: 0, wind: -7, size: 1.9 },
    fen: { color: '#dcff78', count: 52, speed: -12, wind: 6, size: 2.6 },
    knight: { color: '#effaff', count: 135, speed: 65, wind: 24, size: 2.5 },
    orrin: { color: '#ff9b41', count: 64, speed: -48, wind: 22, size: 2, beacon: [.938, .225, -1] },
    queen: { color: '#ffce85', count: 65, speed: -16, wind: -4, size: 1.8 },
    saltmere: { color: '#acdfff', count: 80, speed: 0, wind: 0, size: 1.4, beacon: [.092, .11, 1] },
    wren: { color: '#ffd18a', count: 35, speed: -9, wind: 15, size: 1.9 },
  };
  const particles = Array.from({ length: 145 }, () => ({
    x: Math.random(), y: Math.random(), depth: .35 + Math.random() * .65, phase: Math.random() * 6.28,
  }));
  let active = places.querySelector('.on').dataset.place;
  const weights = { [active]: 1 };
  places.addEventListener('scenechange', ({ detail }) => {
    active = detail;
    weights[active] ??= 0;
  });

  let width, height, frame, last;
  let time = 0;
  let visible = false;

  function glow(x, y, radius, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, color + '00');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function landscape(name, scene) {
    // Match object-fit: cover and the edge anchors used by the paintings.
    const imageHeight = name === 'wren' ? height * .84 : height;
    const w = Math.max(width, imageHeight * 1920 / 1098);
    const h = w * 1098 / 1920;
    const left = name === 'orrin' ? width - w : 0;
    const top = name === 'wren' ? imageHeight - h : 0;
    if (name === 'wren') {
      ctx.save();
      ctx.globalAlpha *= .55 + .12 * Math.sin(time * 4) + .07 * Math.sin(time * 9);
      glow(w * .102, top + h * .252, 68, '#ffae45');
      ctx.restore();
    }
    if (scene.beacon) {
      const [x, y, direction] = scene.beacon;
      ctx.save();
      ctx.translate(left + w * x, h * y);
      ctx.scale(direction, 1);
      ctx.rotate(.11 * Math.sin(time * .65));
      const reach = width * (.45 + .16 * Math.cos(time * .65));
      const beam = ctx.createLinearGradient(0, 0, reach, 0);
      beam.addColorStop(0, '#ffdfa480');
      beam.addColorStop(1, '#ffdfa400');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(reach, -reach * .1);
      ctx.lineTo(reach, reach * .1);
      ctx.lineTo(0, 4);
      ctx.fill();
      glow(0, 0, 45, '#ffda88');
      ctx.restore();
    }
    const horizon = { orrin: .8, saltmere: .69, wren: .61 }[name];
    if (!horizon) return;
    ctx.save();
    ctx.fillStyle = scene.color;
    for (const p of particles) {
      const x = name === 'orrin' ? p.x * .68 : .4 + p.x * .6;
      ctx.globalAlpha = weights[name] * .55 * Math.max(0, Math.sin(time * 3 + p.phase));
      ctx.fillRect(left + w * x + 6 * Math.sin(time + p.phase), top + h * (horizon + p.y * .15), 14 * p.depth, 1.5);
    }
    ctx.restore();
  }

  function starlight(x, y, radius) {
    glow(x, y, radius, '#519bff');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, .09);
    glow(0, 0, radius * 1.5, '#d7fcff');
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - .55, y - radius * .55, 1.1, radius * 1.1);
  }

  function orbit() {
    const w = Math.max(width, height * 1920 / 1098);
    const h = w * 1098 / 1920;
    const left = (width - w) * .44;
    const top = (height - h) / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(left, top);

    // Trace the painted planet's lower limb in normalized image coordinates.
    const offset = Math.min(.06 + .045 * Math.sin(time * .38), Math.max(0, (width * .94 - left) / w - .71));
    const x = w * (.71 + offset);
    const y = h * (.306 - 2.47 * offset ** 2);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-2.8 * offset);
    ctx.globalAlpha *= .76 + .2 * Math.sin(time * 1.2);
    const radius = Math.min(135, width * .16);
    glow(0, 0, radius, '#174fbd');
    glow(0, 0, radius * .4, '#50beff');
    glow(0, 0, radius * .13, '#fff5ce');
    ctx.scale(1, .055);
    glow(0, 0, radius * 1.45, '#81cfff');
    ctx.restore();

    ctx.globalAlpha *= .75 + .13 * Math.sin(time * 10) + .09 * Math.sin(time * 17);
    ctx.translate(w * .163, h * .431);
    ctx.rotate(.31);
    glow(0, 0, 32, '#ff6426');
    ctx.scale(1, .08);
    glow(-54, 0, 93, '#ff7724');
    ctx.restore();
  }

  function meteor(delay, scale) {
    const elapsed = time - delay;
    const progress = (elapsed % 6.5) / 1.25;
    if (progress < 0 || progress >= 1) return;
    ctx.save();
    ctx.globalAlpha *= Math.sin(progress * Math.PI);
    const side = Math.floor(elapsed / 6.5) % 2;
    ctx.translate(width * (side ? .96 : .04), height * (.1 + delay * .18));
    ctx.scale(side ? -1 : 1, 1);
    ctx.translate(progress * width * .32, progress * height * .17);
    ctx.rotate(Math.atan2(height * .17, width * .32));
    ctx.scale(scale, scale);
    const trail = ctx.createLinearGradient(-110, 0, 0, 0);
    trail.addColorStop(0, '#83caff00');
    trail.addColorStop(1, '#e2faff');
    ctx.strokeStyle = trail;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-110, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();
    starlight(0, 0, 9);
    ctx.restore();
  }

  const wrap = (value, length) => ((value % length) + length) % length;
  function paint(name, opacity) {
    const scene = scenes[name];
    ctx.globalAlpha = opacity;
    landscape(name, scene);
    if (name === 'nadia') {
      orbit();
      meteor(.25, 1);
      meteor(.57, .58);
    }
    if (name !== 'queen') {
      ctx.save();
      ctx.scale(1, .23);
      ctx.globalAlpha *= .085;
      for (let i = 0; i < 9; i++) {
        const x = wrap(i * 173 + time * 10, width + 520) - 260;
        glow(x, height * (1.55 + .48 * Math.sin(i * 4)), 260, scene.color);
      }
      ctx.restore();
    }
    const count = Math.round(scene.count * Math.min(1, width / (name === 'nadia' ? 720 : 1000)));
    for (let i = 0; i < count; i++) {
      const { x, y, phase, depth } = particles[i];
      const pulse = .55 + .45 * Math.sin(phase + time * (1 + depth * 2));
      const sway = scene.speed ? Math.sin(time + phase) * 14 : 0;
      const px = wrap(x * width + time * scene.wind * depth + sway, width);
      const py = wrap(y * height + time * scene.speed * depth, height);
      const radius = scene.size * depth;
      ctx.globalAlpha = opacity * (name === 'knight' ? depth : pulse);
      if (name === 'nadia' && i % 5 === 0) starlight(px, py, radius * (4 + pulse * 4));
      if (scene.speed && name !== 'knight') glow(px, py, radius * 5, scene.color);
      ctx.fillStyle = scene.color;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - last < 32) return;
    const dt = Math.min(.08, (now - last) / 1000);
    last = now;
    time += dt;
    ctx.clearRect(0, 0, width, height);
    for (const name of Object.keys(weights)) {
      const target = name === active ? 1 : 0;
      weights[name] += (target - weights[name]) * (1 - Math.exp(-4 * dt));
      if (weights[name] < .01 && !target) delete weights[name];
      else paint(name, weights[name]);
    }
  }

  function resetPointer() {
    for (const key of ['sky-x', 'sky-y']) places.style.removeProperty('--' + key);
    for (const key of ['fan-x', 'fan-y']) fan.style.removeProperty('--' + key);
    fan.querySelector('.tracking')?.classList.remove('tracking');
  }

  hero.addEventListener('pointermove', (event) => {
    if (motion.matches || event.pointerType !== 'mouse') return;
    const rect = hero.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - .5;
    const y = (event.clientY - rect.top) / rect.height - .5;
    places.style.setProperty('--sky-x', -18 * x + 'px');
    places.style.setProperty('--sky-y', -16 * y + 'px');
    fan.style.setProperty('--fan-x', 10 * x + 'px');
    fan.style.setProperty('--fan-y', 8 * y + 'px');
    const card = event.target.closest('.card');
    const previous = fan.querySelector('.tracking');
    if (previous !== card) previous?.classList.remove('tracking');
    if (!card) return;
    const box = card.getBoundingClientRect();
    const u = (event.clientX - box.left) / box.width;
    const v = (event.clientY - box.top) / box.height;
    card.style.setProperty('--shine-x', u * 100 + '%');
    card.style.setProperty('--shine-y', v * 100 + '%');
    card.style.setProperty('--pitch', (.5 - v) * 12 + 'deg');
    card.style.setProperty('--yaw', (u - .5) * 16 + 'deg');
    card.classList.add('tracking');
  });
  hero.addEventListener('pointerleave', resetPointer);
  hero.addEventListener('click', resetPointer);

  function sync() {
    cancelAnimationFrame(frame);
    if (motion.matches || !visible || document.hidden) {
      resetPointer();
      canvas.width = 0;
      return;
    }
    width = places.clientWidth;
    height = places.clientHeight;
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(2000000 / (width * height)));
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }
  new ResizeObserver(sync).observe(places);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(hero);
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
})();
