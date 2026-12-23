const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Hover or focus a reel: a silent 5-second preview plays while the pointer or focus stays.
document.querySelectorAll('.reel__play').forEach((btn) => {
  const frame = btn.querySelector('.reel__frame');
  let v = null;
  const start = () => {
    if (calm) return;
    if (!v) {
      v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', src: btn.dataset.preview });
      v.setAttribute('aria-hidden', 'true');
      frame.append(v);
    }
    v.play().then(() => frame.classList.add('is-previewing')).catch(() => {});
  };
  const stop = () => { frame.classList.remove('is-previewing'); if (v) v.pause(); };
  // In the curved carousel every visible card plays on its own, so hover and focus leave previews alone
  const arcOn = () => btn.closest('.is-arc');
  btn.addEventListener('pointerenter', () => { if (!arcOn()) start(); });
  btn.addEventListener('pointerleave', () => { if (!arcOn()) stop(); });
  btn.addEventListener('focus', () => { if (!arcOn()) start(); });
  btn.addEventListener('blur', () => { if (!arcOn()) stop(); });
  btn._preview = { start, stop };

  // Press: the full reel with sound in the player.
  btn.addEventListener('click', () => {
    const dlg = document.querySelector('.reel-player');
    const pv = dlg.querySelector('.player__video');
    stop();
    pv.src = btn.dataset.src;
    pv.setAttribute('aria-label', btn.getAttribute('aria-label').replace(/^Play /, ''));
    document.querySelector('.feature__video')?.pause();   // never two soundtracks at once
    dlg.showModal();
    pv.play().catch(() => {});
  });
});

// The player closes on its button, a click outside the video, or Escape.
const dlg = document.querySelector('.reel-player');
if (dlg) {
  const pv = dlg.querySelector('.player__video');
  dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { pv.pause(); pv.removeAttribute('src'); pv.load(); });
}

// Posters open full size in the viewer; it closes the same ways as the player.
const viewer = document.querySelector('.viewer');
if (viewer) {
  const vi = document.createElement('img');
  vi.className = 'viewer__img';
  viewer.querySelector('.player__body').prepend(vi);
  document.querySelectorAll('.slot__open').forEach((b) => b.addEventListener('click', () => {
    const img = b.querySelector('img');
    vi.src = b.dataset.full; vi.alt = img.alt;
    viewer.showModal();
  }));
  viewer.querySelector('[data-close]').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener('close', () => { vi.removeAttribute('src'); });
}

// Rail buttons move the reels by one screenful.
const rail = document.getElementById('reel-rail');
document.querySelectorAll('[data-rail]').forEach((b) => b.addEventListener('click', () => {
  const dir = b.dataset.rail === 'next' ? 1 : -1;
  if (rail._arc) { rail._arc.shift(dir * 3); return; }
  rail.scrollBy({ left: dir * rail.clientWidth, behavior: calm ? 'auto' : 'smooth' });
}));

// ---------- Motion: only when the visitor has not asked for less ----------
if (!calm) {
  const root = document.documentElement;
  root.classList.add('motion');
  const screens = [...document.querySelectorAll('.screen')];
  const bar = document.querySelector('.masthead');

  // Stagger index for cards, rows and slots
  document.querySelectorAll('.gallery__grid, .roll, .specs').forEach((list) => {
    [...list.children].forEach((el, i) => { el.dataset.i = ''; el.style.setProperty('--i', i % 6); });
  });

  // Each screen deals its parts in once
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), { threshold: 0.22 });
  screens.forEach((s) => io.observe(s));

  // Scroll-linked values, one rAF per frame
  let lastY = scrollY, queued = false;
  const update = () => {
    queued = false;
    const vh = innerHeight;
    // Read every position first, then write, so the browser lays out once per frame
    const rects = screens.map((s) => s.getBoundingClientRect());
    const tl = document.querySelector('.timeline');
    const t = tl && tl.getBoundingClientRect();
    const max = root.scrollHeight - vh;
    const dl = document.querySelector('.dotline'), d = dl && dl.offsetParent && dl.getBoundingClientRect();
    screens.forEach((s, i) => {
      const r = rects[i];
      if (r.bottom < -vh || r.top > 2 * vh) return;
      const p = -((r.top + r.height / 2) - vh / 2) / (vh / 2 + r.height / 2);
      s.style.setProperty('--p', Math.max(-1, Math.min(1, p)).toFixed(3));
      s.style.setProperty('--e', Math.max(0, Math.min(1, (vh - r.top) / vh)).toFixed(3));
    });
    // Edit timeline: the playhead runs from the left edge as the strip enters to the right edge as it nears the top
    if (t) tl.style.setProperty('--t', Math.max(0, Math.min(1, (vh - t.bottom) / (vh * 0.7))).toFixed(3));
    root.style.setProperty('--progress', max > 0 ? (scrollY / max).toFixed(4) : 0);
    // Credits line: its tip tracks 80% down the viewport, so it lengthens as you scroll and shortens as you scroll back
    if (d && d.height) { const g = Math.max(0, Math.min(1, (vh * 0.8 - d.top) / d.height)); dl.style.setProperty('--g', g.toFixed(3)); dl.style.setProperty('--gpx', (g * d.height).toFixed(1) + 'px'); }
    const y = scrollY;
    bar.classList.toggle('is-hidden', y > lastY && y > vh * 0.6 && !bar.classList.contains('is-open') && !bar.contains(document.activeElement));
    lastY = y;
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();

  // Client strip: clone the names so the loop is seamless (hover or keyboard focus pauses it, see .billing in style.css)
  const list = document.querySelector('.billing__list');
  if (list) [...list.children].forEach((li) => { const c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true'); list.append(c); });
}

// ---------- Curved reel carousel (MotionSites "Reelmark" pattern) ----------
// Cards sit on the inside of a cylinder, drift right to left, and can be dragged and flung.
// Visible cards play their silent previews; a tap or click still opens the full reel with sound.
if (!calm && rail) {
  const cards = [...rail.children];
  const N = cards.length;
  rail.classList.add('is-arc');
  let W, R, cw, P, L, persp, speed;
  const measure = () => {
    W = rail.clientWidth;
    cw = W < 640 ? W * 0.36 : Math.max(150, Math.min(210, W * 0.135));
    P = cw * 1.2; L = N * P;   // wide enough spacing that neighbours never overlap, even where the edges come forward
    R = W / 1.8; persp = R * 1.7;
    speed = W < 640 ? 28 : 42;
    rail.style.setProperty('--card-w', cw + 'px');
    rail.style.setProperty('--arc-h', Math.round(cw * 16 / 9 * 1.42 + 24) + 'px');
    rail.style.setProperty('--arc-p', Math.round(persp) + 'px');
  };
  measure();
  addEventListener('resize', measure);

  let offset = 0, vel = 0, pending = 0, hold = false, dragging = false, moved = 0, lastX = 0, lastT = 0, running = false, prev = 0;
  const wrap = (v) => ((v % L) + L) % L;
  let best, mid, shown = -1;
  const place = () => {
    best = 1e9; mid = 0;
    cards.forEach((li, i) => {
      const t = wrap(i * P + offset + L / 2) - L / 2;          // arc distance from the centre
      const th = t / R;                                          // angle on the cylinder
      const o = Math.max(0, 1 - Math.abs(t) / P), lift = o * o * (3 - 2 * o);
      if (Math.abs(t) < best) { best = Math.abs(t); mid = i; }
      const z = 0.25 * R * (1 - Math.cos(th)) + lift * cw * 0.12; // edges come toward the viewer; the centre reel steps forward
      const x = t;   // even sideways spacing: on a true cylinder (R·sin) the cards bunch up and overlap toward the edges; the curve stays in z and the turn
      const k = persp / (persp - z);
      const off = Math.abs(th) > 1.35 || Math.abs(x * k) > W / 2 + cw * 1.2;
      li.classList.toggle('is-off', off);
      li.style.transform = off ? '' : `translate3d(${x.toFixed(1)}px, 0, ${z.toFixed(1)}px) rotateY(${(-th * 0.7).toFixed(4)}rad)`;
      const play = !off && Math.abs(x * k) < W / 2;
      if (play !== li._playing) { li._playing = play; const b = li.querySelector('.reel__play')._preview; play ? b.start() : b.stop(); }
    });
    if (mid !== shown) { nowShowing(mid, shown < 0 ? 0 : 1); shown = mid; }
  };
  // Now showing: the centre reel's brand and runtime slide up through a mask (VHS Archive caption swap)
  const caption = rail.nextElementSibling;
  const nowShowing = (i, animate) => {
    const tag = cards[i].querySelector('.tag');
    const lines = [tag.querySelector('b').textContent, `Reel ${i + 1} of ${N}, ${tag.querySelector('.num').textContent}`];
    caption.querySelectorAll('.nowshowing__mask').forEach((mask, j) => {
      const next = document.createElement('span'); next.textContent = lines[j];
      [...mask.children].forEach((old) => {
        if (!animate) return old.remove();
        old.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-105%)' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }).onfinish = () => old.remove();
      });
      mask.append(next);
      if (animate) next.animate([{ transform: 'translateY(105%)' }, { transform: 'translateY(0)' }], { duration: 650, delay: j * 60, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    });
  };
  const tick = (now) => {
    if (!running) return;
    const dt = Math.min(0.05, (now - (prev || now)) / 1000); prev = now;
    if (!dragging) {
      if (Math.abs(vel) > 1) { offset += vel * dt; vel *= Math.pow(0.05, dt); }
      else vel = 0;
      if (pending) { const step = pending * Math.min(1, dt * 6); offset += step; pending -= step; if (Math.abs(pending) < 0.5) pending = 0; }
      if (!hold && !vel && !pending) offset -= speed * dt;
    }
    place();
    requestAnimationFrame(tick);
  };
  new IntersectionObserver(([e]) => {
    running = e.isIntersecting;
    if (running) { prev = 0; requestAnimationFrame(tick); }
    else cards.forEach((li) => { if (li._playing) { li._playing = false; li.querySelector('.reel__play')._preview.stop(); } });
  }).observe(rail);
  place();

  // Drag and fling; a real drag swallows the click that follows it
  rail.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true; moved = 0; vel = 0; pending = 0; lastX = e.clientX; lastT = performance.now();
  });
  addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const now = performance.now(), dx = e.clientX - lastX;
    moved += Math.abs(dx);
    if (moved > 6 && !rail.classList.contains('is-dragging')) { rail.classList.add('is-dragging'); rail.setPointerCapture?.(e.pointerId); }
    offset += dx; vel = dx / Math.max(0.008, (now - lastT) / 1000);
    lastX = e.clientX; lastT = now;
  });
  const release = () => { if (!dragging) return; dragging = false; rail.classList.remove('is-dragging'); if (performance.now() - lastT > 80) vel = 0; };
  addEventListener('pointerup', release); addEventListener('pointercancel', release);
  rail.addEventListener('click', (e) => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); moved = 0; } }, true);

  // Hover pauses the drift so a card is easy to pick; keyboard focus brings the card to the centre
  rail.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hold = true; });
  rail.addEventListener('pointerleave', () => { hold = false; });
  rail.addEventListener('focusin', (e) => {
    const li = e.target.closest('.reel'); if (!li) return;
    hold = true;
    pending = -(wrap(cards.indexOf(li) * P + offset + L / 2) - L / 2);
  });
  rail.addEventListener('focusout', () => { hold = false; });
  rail._arc = { shift: (n) => { vel = 0; pending -= n * P; } };
}

// ---------- Frame sphere (MotionSites "Nature Portfolio" pattern) ----------
// Harsh's posters sit on a globe around the Posters title. Drag to turn it; press a poster to open it full size.
const gallery = document.querySelector('.gallery');
if (!calm && gallery) {
  const head = gallery.querySelector('.gallery__head .head');
  const posters = [...gallery.querySelectorAll('.slot__open')];
  const items = [];
  for (let r = 0; r < 3; r++) posters.forEach((b) => items.push(b));   // posters and photographs, each shown three times round the globe
  const orbit = document.createElement('div'); orbit.className = 'orbit';
  // Two copies of the globe's frame share one rotation: posters on the far side sit behind the title, near ones in front
  const world = document.createElement('div'); world.className = 'orbit__world orbit__world--back';
  const front = document.createElement('div'); front.className = 'orbit__world orbit__world--front';
  const hw = document.createElement('div'); hw.className = 'orbit__head';
  gallery.querySelector('.gallery__head').before(orbit); orbit.append(world, hw, front); hw.append(head);   // the title lies flat over the globe, so it never re-renders in 3D
  const N = items.length, GA = Math.PI * (3 - Math.sqrt(5));
  const cards = items.map((src, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'orbit__card';
    const si = src.querySelector('img');
    if (+si.getAttribute('width') > +si.getAttribute('height')) b.classList.add('orbit__card--wide');   // landscape photographs keep their shape
    // The first copy of each poster is a real control (the grid copy is hidden); repeats stay decorative
    if (i < posters.length) b.setAttribute('aria-label', src.getAttribute('aria-label'));
    else { b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); }
    const img = document.createElement('img'); img.src = src.querySelector('img').getAttribute('src'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
    b.append(img); world.append(b);
    b.addEventListener('click', () => { if (moved < 7) src.click(); });
    b.addEventListener('focus', () => { focusOn = b; });
    b.addEventListener('blur', () => { if (focusOn === b) focusOn = null; });
    return b;
  });
  let R = 300, focusOn = null, persp = 1150, phone = false;
  gallery.classList.add('has-orbit');
  let tx = 0, ty = 0, px = 0, py = 0, lastPar = '', lastK = [];   // cursor parallax on the title: target and eased position, -1..1
  const layout = () => {
    const w = innerWidth;
    phone = w < 640;
    R = Math.round(Math.max(140, Math.min(420, w * (phone ? 0.5 : 0.32), innerHeight * 0.44)));
    const cw = Math.round(R * (phone ? 0.47 : 0.29));   // small enough that neighbours never cut through each other
    orbit.style.setProperty('--ocw', cw + 'px');
    orbit.style.setProperty('--orbit-h', Math.round(2 * R + cw * 1.6) + 'px');
    persp = phone ? 1000 : 1150;
    orbit.style.setProperty('--orbit-p', persp + 'px');
    orbit.style.setProperty('--hw', Math.round(R * 1.4) + 'px');
    orbit.style.setProperty('--ofs', Math.round(R * 0.2) + 'px');
    // On phones the globe is too small to hold the title, so the title sits above it instead of inside it
    const narrow = w < 640;
    if (narrow && head.parentNode === hw) { orbit.before(head); head.classList.add('head--above'); }
    else if (!narrow && head.parentNode !== hw) { hw.append(head); head.classList.remove('head--above'); }
    if (narrow) { lastPar = ''; lastK = []; hw.style.translate = ''; head.style.removeProperty('--kx'); head.style.removeProperty('--ky'); }
    // Laptop: cards scattered evenly over the whole globe, so near ones pass over far ones (Harsh wants that overlap).
    // Phones: three rings of flat tiles, each inside its own cell (sizes from tools/rings.cjs), so images never cover each other;
    // the order keeps the two landscape photographs apart.
    const spots = new Map();
    if (phone) {
      const order = [0, 1, 5, 2, 3, 6, 4];
      [[5, 46, 0.5], [7, 0, 0], [5, -46, 0.5]].forEach(([count, lat, turn]) => {
        for (let j = 0; j < count; j++) {
          const k = spots.size, la = lat * Math.PI / 180, lo = (j / count + turn) * 2 * Math.PI;
          spots.set(order[k % 7] + 7 * Math.floor(k / 7), { x: Math.cos(la) * Math.sin(lo), y: Math.sin(la), z: Math.cos(la) * Math.cos(lo) });
        }
      });
    } else {
      cards.forEach((c, i) => {
        const y = 1 - (i / (N - 1)) * 2, rad = Math.sqrt(Math.max(0, 1 - y * y)), th = i * GA;
        spots.set(i, { x: Math.cos(th) * rad, y, z: Math.sin(th) * rad });
      });
    }
    cards.forEach((c, i) => {
      const spot = spots.get(i);
      c.style.display = spot ? '' : 'none';
      if (spot) c._v = spot; else c._v = c._v || { x: 0, y: 0, z: -1 };
      const { x, y, z } = c._v;
      const lat = Math.asin(y) * 180 / Math.PI, lon = Math.atan2(x, z) * 180 / Math.PI;
      c.style.transform = `translate3d(${(x * R).toFixed(1)}px, ${(-y * R).toFixed(1)}px, ${(z * R).toFixed(1)}px) rotateY(${lon.toFixed(2)}deg) rotateX(${lat.toFixed(2)}deg)`;
    });
  };
  layout(); addEventListener('resize', layout);

  let yaw = 0, pitch = -8, vx = 0, vy = 0, dragging = false, moved = 0, lx = 0, ly = 0, running = false, prev = 0;
  const rad = Math.PI / 180;
  const frame = (now) => {
    if (!running) return;
    const dt = Math.min(0.05, (now - (prev || now)) / 1000); prev = now;
    if (!dragging) {
      yaw += vx; pitch += vy; vx *= 0.94; vy *= 0.94;
      if (Math.abs(vx) < 0.002) vx = 0; if (Math.abs(vy) < 0.002) vy = 0;
      if (focusOn) {                                          // keyboard focus turns the focused poster to face you
        const { x, y, z } = focusOn._v;
        const ty = -Math.atan2(x, z) / rad, tp = Math.asin(y) / rad;
        let dy = ((ty - yaw) % 360 + 540) % 360 - 180;
        yaw += dy * Math.min(1, dt * 6); pitch += (tp - pitch) * Math.min(1, dt * 6);
      } else if (!vx) yaw += 7 * dt;                // a slow idle turn that keeps going under the cursor
    }
    pitch = Math.max(-32, Math.min(32, pitch));
    // Parallax: the flat title drifts toward the cursor (2D translate only, so it stays crisp) and its extrusion swings the other way
    px += (tx - px) * Math.min(1, dt * 5); py += (ty - py) * Math.min(1, dt * 5);
    const par = `${(px * 22).toFixed(1)}px ${(py * 16).toFixed(1)}px`;
    if (par !== lastPar && head.parentNode === hw) {
      lastPar = par; hw.style.translate = par;
      // the extrusion is ~10 text-shadow layers, so it repaints only in 0.05 steps, not every frame
      const kx = (Math.round((0.7 - px * 0.9) * 20) / 20).toFixed(2), ky = (Math.round((0.7 - py * 0.9) * 20) / 20).toFixed(2);
      if (kx !== lastK[0] || ky !== lastK[1]) { lastK = [kx, ky]; head.style.setProperty('--kx', kx); head.style.setProperty('--ky', ky); }
    }
    world.style.transform = front.style.transform = `rotateY(${yaw.toFixed(2)}deg) rotateX(${pitch.toFixed(2)}deg)`;
    const cp = Math.cos(pitch * rad), sp = Math.sin(pitch * rad), cy = Math.cos(yaw * rad), sy = Math.sin(yaw * rad);
    cards.forEach((c) => {
      const { x, y, z } = c._v;
      const y1 = -y * cp - z * sp, z1 = -y * sp + z * cp;     // rotateX, then rotateY, as CSS applies them
      const zf = -x * sy + z1 * cy;
      const base = 0.14 + 0.86 * Math.pow((zf + 1) / 2, 0.85);
      const d = (0.85 * (1 - base)).toFixed(2);
      if (d !== c._d) { c._d = d; c.style.setProperty('--d', d); }
      // A poster turned edge-on (at the globe's rim) fades out, so it never shows as a thin sliver
      const x2 = x * cy + z1 * sy, vx2 = -x2 * R, vy2 = -y1 * R, vz2 = persp - zf * R;
      const facing = (x2 * vx2 + y1 * vy2 + zf * vz2) / Math.hypot(vx2, vy2, vz2), face = phone ? facing : Math.abs(facing);   // phones hide cards turned away
        // how squarely the poster faces the camera
      const edge = Math.min(1, Math.max(0, (face - 0.12) / 0.25)), o = (edge * edge * (3 - 2 * edge)).toFixed(2);
      if (o !== c._o) { c._o = o; c.style.opacity = o; c.style.visibility = o === '0.00' ? 'hidden' : ''; }
      const near = zf > 0;                                    // which side of the title this poster is on
      if (near !== c._near) { c._near = near; const had = document.activeElement === c; (near ? front : world).append(c); if (had) c.focus({ preventScroll: true }); }
    });
    requestAnimationFrame(frame);
  };
  new IntersectionObserver(([e]) => { running = e.isIntersecting; if (running) { prev = 0; requestAnimationFrame(frame); } }).observe(orbit);

    orbit.addEventListener('pointerleave', () => { tx = ty = 0; });
  orbit.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = orbit.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2)));
    ty = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (r.height / 2)));
  });
  orbit.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; dragging = true; moved = 0; vx = vy = 0; lx = e.clientX; ly = e.clientY; });
  addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.pointerType === 'touch' ? 0 : e.clientY - ly;
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 6) orbit.classList.add('is-dragging');
    yaw += dx * 0.13; pitch -= dy * 0.13; vx = dx * 0.13; vy = -dy * 0.13;
    lx = e.clientX; ly = e.clientY;
  });
  const drop = () => { if (!dragging) return; dragging = false; orbit.classList.remove('is-dragging'); };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
}

// ---------- Marigold petals over the hero (MotionSites "Oda Hero" pattern) ----------
const hero = document.querySelector('.hero');
if (!calm && hero) {
  const cv = document.createElement('canvas'); cv.className = 'petals'; cv.setAttribute('aria-hidden', 'true');
  hero.querySelector('.hero__grid').before(cv);
  const ctx = cv.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const hues = ['--color-accent', '--color-saffron', '--color-marigold-2', '--color-sindoor'].map((t) => css.getPropertyValue(t).trim()).filter(Boolean);
  let W, H, petals = [], dpr;
  const seed = (p, top) => Object.assign(p, {
    x: Math.random() * W, y: top ? -20 - Math.random() * H * 0.3 : Math.random() * H,
    r: 5 + Math.random() * 7, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 2.4,
    vy: 26 + Math.random() * 34, sway: 14 + Math.random() * 22, ph: Math.random() * 6.28, flip: Math.random() * 6.28,
    c: hues[Math.floor(Math.random() * hues.length)],
  });
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1); W = hero.clientWidth; H = hero.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = W < 640 ? 14 : 26;
    petals = Array.from({ length: n }, (_, i) => petals[i] || seed({}, false));
    petals.length = n;
  };
  size(); addEventListener('resize', size);
  let on = false, last = 0;
  const draw = (now) => {
    if (!on) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    ctx.clearRect(0, 0, W, H);
    petals.forEach((p) => {
      p.y += p.vy * dt; p.ph += dt * 1.3; p.rot += p.vr * dt; p.flip += dt * 3;
      const x = p.x + Math.sin(p.ph) * p.sway;
      if (p.y > H + 20) seed(p, true);
      ctx.save(); ctx.translate(x, p.y); ctx.rotate(p.rot); ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(p.flip)));
      ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.6, 0, 0, 6.283); ctx.fill();
      ctx.restore();
    });
    requestAnimationFrame(draw);
  };
  new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on) { last = 0; requestAnimationFrame(draw); } }).observe(hero);
}

// ---------- About props assemble on scroll (MotionSites "Oda Hero" suit-up) ----------
// Each prop grows from its base in its own window of scroll, with a small overshoot; scrolling back takes them off again.
const about = document.getElementById('about');
if (!calm && about) {
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const backOut = (t, k) => 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2);
  const pieces = [['.prop--clapper', 0.04, 0.34, 0.2, 0.1, 1.3], ['.prop--camera', 0.2, 0.52, 0.12, 0.3, 1.4]]
    .map(([sel, ...r]) => [about.querySelector(sel), ...r]).filter((p) => p[0]);
  let q = false;
  const fit = () => {
    q = false;
    const r = about.getBoundingClientRect();
    const p = clamp((innerHeight - r.top) / (innerHeight * 0.9));
    pieces.forEach(([el, a, b, sx, sy, k]) => {
      const t = clamp((p - a) / (b - a)), e = backOut(t, k);
      el.style.opacity = t <= 0 ? '0' : Math.min(1, t / 0.07).toFixed(2);
      el.style.scale = `${(sx + (1 - sx) * e).toFixed(3)} ${(sy + (1 - sy) * e).toFixed(3)}`;
    });
  };
  addEventListener('scroll', () => { if (!q) { q = true; requestAnimationFrame(fit); } }, { passive: true });
  fit();
}

// ---------- Scroll fade-in, piece by piece ----------
// The About section is taller than a phone screen, so its title, text and timeline fade up one by one as each scrolls in,
// rather than all at once when the section first appears. Pieces arriving together are staggered.
if (!calm && about) {
  const parts = [...about.querySelectorAll('.about__head .title, .about__lead, .about__more, .timeline')];
  parts.forEach((el) => el.setAttribute('data-reveal', ''));
  const rio = new IntersectionObserver((entries) => {
    let n = 0;
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.style.setProperty('--rd', `${n++ * 140}ms`);
      e.target.classList.add('is-shown'); rio.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -12% 0px' });
  parts.forEach((el) => rio.observe(el));
}

// ---------- Marigolds grow out of the contact title (MotionSites "Poppy Type" pattern) ----------
// Each letter sends up an inked stem ending in a marigold, a bud, a leaf or a curl. Lines tremble like
// stop-motion drawing and lean toward the pointer. Reduced motion shows the finished garden, still.
const contactTitle = document.getElementById('contact-title');
if (contactTitle) {
  const box = contactTitle.closest('.ticket__main');
  const cv = document.createElement('canvas'); cv.className = 'bloom'; cv.setAttribute('aria-hidden', 'true');
  box.prepend(cv);
  const ctx = cv.getContext('2d');
  const tok = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const C = { stem: tok('--color-leaf'), petal: [tok('--color-saffron'), tok('--color-accent'), tok('--color-marigold-2')], core: tok('--color-sindoor-2'), ink: tok('--color-ink') };
  let seed = 7;
  const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const spring = (t) => (t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(15 * t));
  let W, H, S, stems = [], t0 = 0, running = false, started = false, mx = -1e4, my = -1e4;

  // One stem: 24 points along a wavy heading, from a base inside the letter
  const vine = (x, y, dir, len, curvy) => {
    const pts = [[x, y]], n = 24, amp = (0.35 + rnd() * 0.45) * curvy, waves = 1 + rnd() * 1.6, bend = (rnd() - 0.5) * 1.2, ph = rnd() * 6.28;
    for (let i = 1; i <= n; i++) {
      const u = i / n, a = dir + bend * u + amp * Math.sin(u * Math.PI * waves + ph) * Math.min(1, 3 * u);
      x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; pts.push([x, y]);
    }
    return pts;
  };
  const build = () => {
    const sec = contactTitle.closest('.screen');
    sec.classList.add('is-measuring', 'is-still');   // entrance transforms off for this one synchronous read (canvas box and letters alike), so no frame is painted
    const r = box.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = parseFloat(getComputedStyle(contactTitle).fontSize);
    seed = 7; stems = [];
    const range = document.createRange(), nodes = [], walk = document.createTreeWalker(contactTitle, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) nodes.push(walk.currentNode);   // the title mixes scripts in nested spans, so walk every text node
    let k = 0, wordStart = true;
    // Only the first line sprouts, from the top of each letter, so stems and flowers stay in the clear space above the title and never sit behind it
    let lineTop = null;
    const band = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--band')) || 32;
    for (const text of nodes) for (let i = 0; i < text.length; i++) {
      if (text.data[i] === ' ') { wordStart = true; continue; }
      range.setStart(text, i); range.setEnd(text, i + 1);
      const g = range.getBoundingClientRect(), cx = g.left - r.left + g.width / 2, top = g.top - r.top + S * 0.36;   // Khand cap top: the stem starts on top of the letter
      if (lineTop === null) lineTop = g.top;
      if (g.top - lineTop > S * 0.5) continue;   // a letter on the second line
      const room = top - band - 6;                      // clear space between the letter tops and the toran band
      const count = wordStart ? 1 : rnd() < 0.7 ? 1 : 0;
      for (let j = 0; j < count; j++) {
        const R = S * (0.2 + rnd() * 0.08);
        if (room < R * 2) continue;   // too little clear space above the letters: no flower here, rather than one touching the band
        const len = Math.max(R + S * 0.12, Math.min(room - R, S * (0.5 + rnd() * 0.5)));   // the flower clears the letters below and the band above
        const pts = vine(cx + (rnd() - 0.5) * g.width * 0.6, top, -Math.PI / 2 + (rnd() - 0.5) * 0.6, len, 0.7);
        const tip = wordStart || rnd() < 0.3 ? 'bloom' : rnd() < 0.5 ? 'bud' : rnd() < 0.5 ? 'leaf' : 'curl';
        const leaves = [];
        for (let q = 0, n = Math.floor(rnd() * 2.4); q < n; q++) leaves.push({ at: 0.3 + rnd() * 0.45, side: q % 2 ? 1 : -1, len: S * (0.16 + rnd() * 0.14), ang: 0.6 + rnd() * 0.4 });
        stems.push({ pts, len, tip, leaves, delay: k * 70 + j * 120, dur: Math.max(320, len * 7), R, hue: C.petal[Math.floor(rnd() * 3)], id: stems.length, rot: rnd() * 6.28 });
      }
      wordStart = false; k++;
    }
    sec.classList.remove('is-measuring'); void sec.offsetWidth; sec.classList.remove('is-still');   // restore without replaying the transition
  };
  // Hand-drawn boil: each element shifts a hair every 120 ms
  const jit = (id, f, s) => { const h = Math.sin(id * 127.1 + f * 311.7 + s) * 43758.5453; return (h - Math.floor(h)) * 2 - 1; };
  const draw = (now) => {
    const el = calm ? 1e6 : now - t0, f = calm ? 0 : Math.floor(now / 120);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    stems.forEach((s) => {
      const t = (el - s.delay) / s.dur; if (t <= 0) return;
      const p = easeOut(Math.min(1, t)), n = Math.max(2, Math.round(p * (s.pts.length - 1)) + 1);
      const jx = calm ? 0 : jit(s.id, f, 1) * 0.8, jy = calm ? 0 : jit(s.id, f, 2) * 0.8;
      const [bx, by] = s.pts[0];
      const lean = (() => { const dx = mx - bx, dy = my - by + S * 0.6, d = Math.hypot(dx, dy), reach = Math.max(220, 3 * S); if (d > reach || calm) return [0, 0]; const k = 1 - d / reach, sm = k * k * (3 - 2 * k); return [dx / d * sm, dy / d * sm]; })();
      const P = (q) => { const [x, y] = s.pts[q], h = Math.max(0, (by - y) / S); return [x + jx + lean[0] * S * 0.14 * (0.5 * h * h + 0.5 * h), y + jy + lean[1] * S * 0.07 * (0.5 * h * h + 0.5 * h)]; };
      ctx.strokeStyle = C.stem; ctx.lineWidth = Math.max(1.4, S * 0.03);
      ctx.beginPath(); ctx.moveTo(...P(0)); for (let q = 1; q < n; q++) ctx.lineTo(...P(q)); ctx.stroke();
      // Leaves spring out as the ink reaches them
      s.leaves.forEach((lf) => {
        const q = Math.round(lf.at * (s.pts.length - 1)); if (q >= n) return;
        const sc = spring((el - s.delay - s.dur * lf.at) / 1000); if (sc <= 0) return;
        const [x, y] = P(q), [x2, y2] = P(Math.min(q + 1, s.pts.length - 1)), a = Math.atan2(y2 - y, x2 - x) + lf.side * lf.ang, L = lf.len * sc;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = C.stem;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(L * 0.5, -L * 0.32, L, 0); ctx.quadraticCurveTo(L * 0.5, L * 0.32, 0, 0); ctx.fill(); ctx.restore();
      });
      if (t < 0.8) return;
      const sp = spring((el - s.delay - s.dur * 0.8) / 1000);
      const [tx, ty] = P(s.pts.length - 1), [px, py] = P(s.pts.length - 2), a = Math.atan2(ty - py, tx - px);
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(calm ? 0 : jit(s.id, f, 3) * 0.035);
      if (s.tip === 'bloom') {
        // Marigold: three rings of ruffled petals opening in turn, then a dark heart
        const R = s.R;
        [[1, 14, 0.36], [0.72, 11, 0.3], [0.45, 8, 0.26]].forEach(([ring, cnt, pr], ri) => {
          const g = spring((el - s.delay - s.dur * 0.8 - ri * 90) / 1000); if (g <= 0) return;
          ctx.fillStyle = ri === 1 ? C.petal[(C.petal.indexOf(s.hue) + 1) % 3] : s.hue;
          for (let q = 0; q < cnt; q++) { const ang = s.rot + ri * 0.4 + q * 6.283 / cnt; ctx.beginPath(); ctx.arc(Math.cos(ang) * R * ring * 0.62 * g, Math.sin(ang) * R * ring * 0.62 * g, R * pr * g, 0, 6.283); ctx.fill(); }
        });
        const c = easeOut(Math.min(1, Math.max(0, (el - s.delay - s.dur * 0.8 - 300) / 520)));
        ctx.fillStyle = C.core; ctx.beginPath(); ctx.arc(0, 0, R * 0.2 * c, 0, 6.283); ctx.fill();
      } else if (s.tip === 'bud') {
        const L = S * 0.13 * sp; ctx.rotate(a); ctx.fillStyle = C.stem; ctx.beginPath(); ctx.ellipse(L * 0.55, 0, L * 0.55, L * 0.42, 0, 0, 6.283); ctx.fill();
        ctx.fillStyle = s.hue; ctx.beginPath(); ctx.ellipse(L * 1.05, 0, L * 0.22, L * 0.34, 0, 0, 6.283); ctx.fill();
      } else if (s.tip === 'leaf') {
        const L = S * 0.26 * sp; ctx.rotate(a); ctx.fillStyle = C.stem; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(L * 0.5, -L * 0.3, L, 0); ctx.quadraticCurveTo(L * 0.5, L * 0.3, 0, 0); ctx.fill();
      } else {
        ctx.rotate(a); ctx.strokeStyle = C.stem; ctx.beginPath(); let cx = 0, cy = 0, ang = 0, r0 = S * 0.07 * sp;
        ctx.moveTo(0, 0); for (let q = 1; q <= 14; q++) { ang += 0.72; r0 *= 0.94; cx += Math.cos(ang) * r0; cy += Math.sin(ang) * r0; ctx.lineTo(cx, cy); } ctx.stroke();
      }
      ctx.restore();
    });
    if (running) requestAnimationFrame(draw);
  };
  const settled = () => { const sc = contactTitle.closest('.screen'); return Promise.all([...sc.querySelectorAll('.ticket, #contact-title')].flatMap((el) => el.getAnimations()).map((an) => an.finished.catch(() => {}))); };
  build();
  addEventListener('resize', () => settled().then(() => { build(); if (!running) draw(performance.now()); }));
  box.addEventListener('pointermove', (e) => { const r = box.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; });
  box.addEventListener('pointerleave', () => { mx = my = -1e4; });
  if (calm) { document.fonts.ready.then(() => { build(); draw(0); }); }
  else new IntersectionObserver(([e]) => {
    running = e.isIntersecting;
    if (running) {
      if (!started) {
        started = true;
        // Measure only once the ticket's entrance has finished: switching transitions off to measure mid-entrance would make it jump
        document.fonts.ready.then(settled).then(() => { build(); t0 = performance.now() + 150; });
      }
      requestAnimationFrame(draw);
    }
  }, { threshold: 0.35 }).observe(box);
}

// ---------- Phone menu ----------
const head = document.querySelector('.masthead');
const menu = document.querySelector('.masthead__menu');
if (head && menu) {
  menu.hidden = false;
  const set = (open) => { head.classList.toggle('is-open', open); menu.setAttribute('aria-expanded', String(open)); menu.textContent = open ? 'Close' : 'Menu'; };
  menu.addEventListener('click', () => set(!head.classList.contains('is-open')));
  head.querySelectorAll('.masthead__nav a').forEach((a) => a.addEventListener('click', () => set(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && head.classList.contains('is-open')) { set(false); menu.focus(); } });
}

// ---------- Touch screens: the reel most in view plays its silent preview ----------
if (!calm && matchMedia('(hover: none)').matches && !(rail && rail._arc)) {
  const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
    const b = e.target._preview; if (!b) return;
    if (e.intersectionRatio >= 0.75) b.start(); else b.stop();
  }), { threshold: [0, 0.75] });
  document.querySelectorAll('.reel__play').forEach((b) => seen.observe(b));
}

// ---------- Email links: open the mail app and also copy the address, with a note ----------
const toast = document.querySelector('.toast');
let toastTimer;
const say = (msg) => {
  if (!toast) return;
  toast.textContent = msg;
  requestAnimationFrame(() => toast.classList.add('is-on'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.classList.remove('is-on'); setTimeout(() => { toast.textContent = ''; }, 300); }, 3500);
};
const copyText = async (text) => {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok;
  }
};
document.querySelectorAll('a[href^="mailto:"]').forEach((a) => a.addEventListener('click', async () => {
  const address = a.getAttribute('href').slice(7).split('?')[0];
  const ok = await copyText(address);
  say(ok ? `Email copied: ${address}` : `Email: ${address}`);
}));

// ---------- Keep the work from being saved casually ----------
// Blocks the right-click and long-press menus, dragging a picture out, and "save page". It deters, it can't prevent:
// anything a browser can show can still be captured with developer tools or a screen recording.
const WORK = 'img, video, .reel, .slot, .orbit, .feature__screen, .hero__panel, .player';
['contextmenu', 'dragstart'].forEach((type) => document.addEventListener(type, (e) => {
  if (e.target instanceof Element && e.target.closest(WORK)) e.preventDefault();
}));
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') e.preventDefault(); });

// ---------- Section cursors: the mouse cursor changes style per section (styles in style.css) ----------
if (!calm && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const MODES = { hero: 'bindi', about: 'playhead', feature: 'finder', reels: 'finder', interval: 'diamond', gallery: 'finder', credits: 'diamond', 'box-office': 'bindi' };
  const HOT = 'a, button, video, summary, [role="button"], .orbit__card';
  const root = document.documentElement;
  const cur = document.createElement('div');
  cur.className = 'cursor'; cur.setAttribute('aria-hidden', 'true');
  cur.innerHTML = '<span class="cursor__ring"><i></i></span><span class="cursor__dot"><i></i></span><span class="cursor__ph"><b></b><em></em><i>00:00:00</i></span><span class="cursor__dm"><i></i></span>'
    + [0, 1, 2, 3].map((c) => `<span class="cursor__fc" data-c="${c}"><i></i></span>`).join('');
  document.body.append(cur);
  const [ring, dot, ph, dm] = cur.children, fcs = [...cur.querySelectorAll('.cursor__fc')], tc = ph.querySelector('i');
  let x = -100, y = -100, rx = x, ry = y, hot = null, mode = '', sec = '', label = '', on = false, looping = false, n = 0;
  const fc = fcs.map(() => ({ x, y }));
  const put = (el, X, Y) => { el.style.transform = `translate3d(${X.toFixed(1)}px, ${Y.toFixed(1)}px, 0)`; };
  const setText = (t) => { if (t !== label) { label = t; tc.textContent = t; } };
  const t0 = performance.now(), pad = (v) => String(v).padStart(2, '0');

  // What is under the pointer right now. Run on a move, on scroll (the page moves under a still pointer)
  // and every few frames while framing a poster (the globe turns posters out from under the pointer).
  const resolve = () => {
    // a modal <dialog> lives in the top layer, above any z-index, so the cursor moves inside it while one is open
    const host = document.querySelector('dialog[open]') || document.body;
    if (cur.parentNode !== host) host.append(cur);
    const t = document.elementFromPoint(x, y);
    const s = t && t.closest('.screen, .masthead, .footer, dialog');
    const name = s && s.classList.contains('screen') ? [...s.classList].find((c) => MODES[c]) || '' : '';
    const m = MODES[name] || 'bindi';
    if (name !== sec) { sec = name; cur.dataset.sec = name; }
    if (m !== mode) { mode = m; cur.dataset.mode = m; }
    const h = t && t.closest(HOT);
    if (h !== hot) { hot = h; cur.classList.toggle('is-hot', !!h); }
  };
  // The native cursor is hidden only while the custom one is showing, so a pen, touch or a hidden cursor always leaves a pointer
  const show = (v) => {
    if (v === on) return;
    on = v; cur.classList.toggle('is-on', v); root.classList.toggle('has-cursor', v);
    if (v) { rx = x; ry = y; fc.forEach((p) => { p.x = x; p.y = y; }); kick(); }
  };
  const kick = () => { if (!looping && on) { looping = true; requestAnimationFrame(frame); } };

  const frame = (now) => {
    if (!on || document.hidden) { looping = false; return; }
    rx += (x - rx) * 0.2; ry += (y - ry) * 0.2;
    put(dot, x, y); put(ph, x, y); put(ring, rx, ry); put(dm, rx, ry);
    let busy = Math.abs(x - rx) > 0.2 || Math.abs(y - ry) > 0.2;
    if (mode === 'finder') {
      if (hot && ++n % 6 === 0) resolve();
      // the four corners trail the pointer as a small frame, or snap out to frame what it is over
      let L = x - 15, T = y - 15, R = x + 15, B = y + 15;
      if (hot) { const r = (hot.closest('.feature__screen') || hot).getBoundingClientRect(); L = r.left - 10; T = r.top - 10; R = r.right + 10; B = r.bottom + 10; }
      [[L, T], [R - 14, T], [L, B - 14], [R - 14, B - 14]].forEach(([X, Y], i) => {
        const p = fc[i]; p.x += (X - p.x) * 0.28; p.y += (Y - p.y) * 0.28; put(fcs[i], p.x, p.y);
        if (Math.abs(X - p.x) > 0.2 || Math.abs(Y - p.y) > 0.2) busy = true;
      });
      if (hot && hot.matches('.orbit__card')) busy = true;   // the poster keeps moving with the globe
    }
    if (mode === 'playhead') {
      busy = true;   // the timecode runs
      if (hot && hot.matches('.reel__play, video, .feature__screen *')) setText('Play');
      else { const f = Math.floor((now - t0) / 40), s = Math.floor(f / 25); setText(`${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(f % 25)}`); }
    }
    if (busy) requestAnimationFrame(frame); else looping = false;   // the loop sleeps once everything has settled
  };

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') { show(false); return; }
    x = e.clientX; y = e.clientY;
    resolve(); show(true); kick();
  }, { passive: true });
  let scrollQueued = false;
  addEventListener('scroll', () => {
    if (!on || scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; resolve(); kick(); });
  }, { passive: true });
  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) show(false); });
  document.addEventListener('visibilitychange', kick);
  addEventListener('pointerdown', () => cur.classList.add('is-down'));
  addEventListener('pointerup', () => cur.classList.remove('is-down'));
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('close', () => requestAnimationFrame(() => { resolve(); kick(); })));
}
