// @ts-nocheck
/* eslint-disable */
// ============================================================
// Cosmos galaxy engine — faithful port of the reference galaxy.js
// Adapted to:
//   - run against a root element (scoped, cleanable)
//   - read a transformed dataset instead of window.MAJARRA_DATA
//   - build sector filter chips dynamically from real data
//   - expose a cleanup function (stops RAF, removes global listeners)
//   - link the profile card to the real institution page
// ============================================================
import type { CosmosDataset } from '@/lib/cosmosData';

export interface InitGalaxyOptions {
  root: HTMLElement;
  dataset: CosmosDataset;
  onViewProfile?: (id: string) => void;
  institutionHref?: (id: string) => string;
}

export function initGalaxy({ root, dataset, onViewProfile, institutionHref }: InitGalaxyOptions): () => void {
  const $ = (s: string, r: ParentNode = root) => r.querySelector(s) as any;
  const $$ = (s: string, r: ParentNode = root) => [...r.querySelectorAll(s)] as any[];
  const { sectors, institutions, edges } = dataset;
  const byId = Object.fromEntries(institutions.map(n => [n.id, n]));
  const mobile = () => innerWidth <= 600;
  const fmt = (n: number) => new Intl.NumberFormat('ar-EG').format(n);
  const normalize = (s: string) => s.normalize('NFKD').replace(/[\u064b-\u065f\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();

  const firstId = institutions[0]?.id ?? null;
  const state: any = { selected: firstId, sector: 'all', query: '', moving: !matchMedia('(prefers-reduced-motion: reduce)').matches, directory: false, profile: false, focused: false };
  const camera: any = { yaw: -.28, pitch: 1.06, zoom: 1, panX: 0, panY: 0 };
  const target: any = { ...camera };

  const canvas = $('#galaxy'), ctx = canvas.getContext('2d', { alpha: false }), universe = $('#universe');
  let width = innerWidth, height = innerHeight, dpr = 1, baseScale = 1, centerX = 0, centerY = 0, lastTime = 0, lastFrame = 0, elapsed = 0, dragging = false, dirty = true, hidden = false;
  let destroyed = false, rafId = 0;
  let seed = 54821;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const gaussian = () => Math.sqrt(-2 * Math.log(Math.max(.00001, random()))) * Math.cos(6.283185 * random());
  const particles: any[] = [], stars: any[] = [], nebulae: any[] = [];
  const rgb = ['181,162,239', '137,172,214', '212,190,226', '225,208,177'];
  for (let i = 0; i < 9000; i++) {
    const bulge = i < 2400;
    const r = bulge ? Math.pow(random(), 1.85) * 155 : 22 + Math.pow(random(), .76) * 450;
    const arm = Math.floor(random() * 4);
    const a = bulge ? random() * Math.PI * 2 : arm * Math.PI / 2 + r * .015 + gaussian() * (.065 + .1 * (r / 450));
    const z = gaussian() * (bulge ? Math.min(12, r * .23) : 6 + 11 * (r / 450));
    particles.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z, r, size: random() < .025 ? 1.5 + random() * 1.2 : .3 + random() * .85, alpha: bulge ? .17 + random() * .5 : .12 + random() * .5, color: bulge ? '238,222,204' : rgb[Math.floor(random() * rgb.length)], phase: random() * Math.PI * 2 });
  }
  for (let i = 0; i < 550; i++) stars.push({ x: random(), y: random(), r: random() < .03 ? 1.3 : .3 + random() * .6, a: .08 + random() * .38, phase: random() * 6.28 });
  for (let i = 0; i < 22; i++) { const r = 100 + random() * 300, a = i * Math.PI / 2 + r * .015; nebulae.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0, size: 45 + random() * 50, color: i % 3 === 0 ? '94,128,181' : '119,78,184' }); }
  institutions.forEach((n: any, i: number) => { const a = i * 2.399963 + .5, r = 195 + (i % 5) * 47; n.world = { x: Math.cos(a) * r, y: Math.sin(a) * r, z: (i % 3 - 1) * 17 }; });
  let starfield = document.createElement('canvas');

  function resize() {
    width = innerWidth; height = innerHeight; dpr = Math.min(devicePixelRatio || 1, 1.6);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    baseScale = mobile() ? Math.min(width * .92, height * .55) / 470 : Math.min(width * .66, height * .76) / 470;
    centerX = width * .5; centerY = height * .54;
    starfield.width = width; starfield.height = height;
    const sctx = starfield.getContext('2d')!;
    sctx.fillStyle = '#060710'; sctx.fillRect(0, 0, width, height);
    for (const s of stars) { sctx.fillStyle = `rgba(200,199,226,${s.a})`; sctx.beginPath(); sctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2); sctx.fill(); if (s.r > 1) { const g = sctx.createRadialGradient(s.x * width, s.y * height, 0, s.x * width, s.y * height, 10); g.addColorStop(0, '#bdadee22'); g.addColorStop(1, '#bdadee00'); sctx.fillStyle = g; sctx.fillRect(s.x * width - 10, s.y * height - 10, 20, 20); } }
    dirty = true;
  }

  let cy = 1, sy = 0, cp = 1, sp = 0;
  const roll = -.29, cr = Math.cos(roll), sr = Math.sin(roll);
  function projection(p: any) { const x = p.x * cy - p.y * sy, yp = p.x * sy + p.y * cy, y = yp * cp - p.z * sp, z = yp * sp + p.z * cp, depth = 1450 / (1450 + z); return { x: centerX + (x * cr - y * sr) * baseScale * camera.zoom * depth + camera.panX, y: centerY + (x * sr + y * cr) * baseScale * camera.zoom * depth + camera.panY, scale: depth * baseScale * camera.zoom, z }; }
  function glow(x: number, y: number, r: number, color: string, strength = 1) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${color},${.18 * strength})`); g.addColorStop(.35, `rgba(${color},${.06 * strength})`); g.addColorStop(1, `rgba(${color},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  function connections(id: string) { return edges.filter(e => e.includes(id)).map(e => byId[e.find(x => x !== id)!]).filter(Boolean); }
  function matches(n: any) { return (state.sector === 'all' || n.sector === state.sector) && normalize(n.name + ' ' + n.city + ' ' + (sectors[n.sector]?.name || '')).includes(state.query); }

  const nodeElements = new Map<string, HTMLElement>();
  institutions.forEach((n: any) => {
    const b = document.createElement('button');
    b.className = 'institution-node'; b.dataset.node = n.id;
    b.style.setProperty('--node-color', sectors[n.sector]?.color || '#a798ef');
    b.setAttribute('aria-label', n.name + '، ' + (sectors[n.sector]?.name || ''));
    b.title = n.name;
    const ring = document.createElement('span'); ring.className = 'node-ring';
    const core = document.createElement('span'); core.className = 'node-core';
    const name = document.createElement('span'); name.className = 'node-name'; name.textContent = n.short;
    b.append(ring, core, name);
    b.addEventListener('pointerdown', e => e.stopPropagation());
    b.addEventListener('click', () => select(n.id));
    $('#node-layer').append(b);
    nodeElements.set(n.id, b);
  });

  // Build sector filter chips dynamically from real data
  function buildSectorChips() {
    const wrap = $('.sector-filters');
    if (!wrap) return;
    wrap.replaceChildren();
    const all = document.createElement('button');
    all.className = 'sector active'; all.dataset.sector = 'all'; all.setAttribute('aria-pressed', 'true'); all.textContent = 'الكل';
    wrap.append(all);
    for (const key of Object.keys(sectors)) {
      const b = document.createElement('button');
      b.className = 'sector'; b.dataset.sector = key; b.setAttribute('aria-pressed', 'false');
      const i = document.createElement('i'); i.style.setProperty('--color', sectors[key].color);
      b.append(i, document.createTextNode(sectors[key].name));
      wrap.append(b);
    }
  }
  buildSectorChips();

  function drawLinks(points: any) {
    const related = new Set(connections(state.selected).map((n: any) => n.id));
    for (const edge of edges) {
      const a = points[edge[0]], b = points[edge[1]]; if (!a || !b) continue;
      const active = edge.includes(state.selected), both = matches(byId[edge[0]]) && matches(byId[edge[1]]); if (!both) continue;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - (active ? 28 : 10); ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.strokeStyle = active ? 'rgba(177,158,226,.50)' : 'rgba(147,130,181,.055)'; ctx.lineWidth = active ? .8 : .5; ctx.stroke();
      if (active) { const phase = (elapsed * .00007 + (edge[1].charCodeAt(0) % 10) * .1) % 1, t = phase, x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mx + t * t * b.x, y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * my + t * t * b.y; ctx.fillStyle = '#e9d5a4'; ctx.beginPath(); ctx.arc(x, y, 1.2, 0, Math.PI * 2); ctx.fill(); }
    }
    return related;
  }

  function render(time: number) {
    if (destroyed) return;
    rafId = requestAnimationFrame(render);
    if (hidden || document.body.classList.contains('cinema-playing')) return;
    if (time - lastFrame < 30) return;
    const dt = Math.min(time - (lastTime || time), 60); lastTime = time; lastFrame = time;
    if (state.moving && !document.querySelector('dialog[open]')) { elapsed += dt; if (!dragging && !state.focused) target.yaw += dt * .000022; dirty = true; }
    for (const k of Object.keys(camera)) { const diff = target[k] - camera[k]; if (Math.abs(diff) > .0001) { camera[k] += diff * (state.moving ? .12 : .4); dirty = true; } }
    if (!dirty) return; dirty = false;
    cy = Math.cos(camera.yaw); sy = Math.sin(camera.yaw); cp = Math.cos(camera.pitch); sp = Math.sin(camera.pitch);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.drawImage(starfield, 0, 0, width, height);
    const center = projection({ x: 0, y: 0, z: 0 });
    ctx.save(); ctx.translate(center.x, center.y); ctx.rotate(roll); ctx.scale(1, Math.max(.3, Math.cos(camera.pitch))); glow(0, 0, 520 * baseScale * camera.zoom, '105,75,162', 1.1); glow(0, 0, 150 * baseScale * camera.zoom, '227,194,160', 1.7); ctx.restore();
    glow(center.x, center.y, 28 * baseScale * camera.zoom, '237,215,190', .9);
    ctx.globalCompositeOperation = 'lighter';
    for (const cloud of nebulae) { const p = projection(cloud); glow(p.x, p.y, cloud.size * p.scale, cloud.color, .28); }
    const step = mobile() ? 2 : 1;
    for (let i = 0; i < particles.length; i += step) { const s = particles[i], p = projection(s); if (p.x < 0 || p.x > width || p.y < 0 || p.y > height) continue; const size = Math.max(.35, s.size * p.scale), a = s.alpha * (.88 + .12 * Math.sin(elapsed * .0004 + s.phase)); ctx.fillStyle = `rgba(${s.color},${a})`; ctx.fillRect(p.x, p.y, size, size); if (s.size > 2) { ctx.fillStyle = `rgba(${s.color},.04)`; ctx.fillRect(p.x - 2, p.y - 2, size + 4, size + 4); } }
    ctx.globalCompositeOperation = 'source-over';
    if (!institutions.length) return;
    const points = Object.fromEntries(institutions.map((n: any) => [n.id, projection(n.world)]));
    const related = drawLinks(points), labels: any[] = [];
    const ordered = [byId[state.selected], ...connections(state.selected), ...institutions.filter((n: any) => n.id !== state.selected && !related.has(n.id))].filter(Boolean);
    const labelIds = new Set<string>();
    for (const n of ordered) { if (!matches(n)) continue; const p = points[n.id], rect = { x: p.x + 25, y: p.y - 10, w: n.short.length * 6.4 + 20, h: 29 }; const overlaps = labels.some(r => rect.x < r.x + r.w + 8 && rect.x + rect.w + 8 > r.x && rect.y < r.y + r.h + 6 && rect.y + rect.h + 6 > r.y); if (!overlaps && (related.has(n.id) || n.id === state.selected || labelIds.size < 9)) { labels.push(rect); labelIds.add(n.id); } }
    for (const n of institutions) { const el = nodeElements.get(n.id)!, p = points[n.id], topOffset = mobile() ? 116 : 90; el.style.transform = `translate3d(${(p.x - 15).toFixed(1)}px,${(p.y - topOffset - 15).toFixed(1)}px,0)`; el.classList.toggle('outside', p.x < 10 || p.x > width - 10 || p.y < 90 || p.y > height - 80); el.classList.toggle('featured', labelIds.has(n.id)); el.classList.toggle('left-label', p.x > width - 190); }
  }

  function setDirectory(open: boolean) { state.directory = open; $('.explore-tools').hidden = !open; $('#directory').hidden = !open; $('#nav-directory').setAttribute('aria-expanded', String(open)); $('#nav-directory').classList.toggle('active', open); $('#nav-galaxy').classList.toggle('active', !open); document.body.classList.toggle('directory-open', open); if (open && mobile()) { setProfile(false); } updateResults(); }
  function setProfile(open: boolean) { state.profile = open && !!state.selected; $('#profile').hidden = !state.profile; $('#reopen-profile').hidden = true; document.body.classList.toggle('profile-open', state.profile); }
  function select(id: string, { focus = false }: any = {}) { state.selected = id; setProfile(true); if (mobile()) setDirectory(false); updateUI(); if (focus || mobile()) focusSelected(); }
  function updateResults() {
    const list = $('#results-list'), items = institutions.filter(matches);
    list.replaceChildren(...items.map((n: any) => { const b = document.createElement('button'); b.className = 'result-item' + (n.id === state.selected ? ' selected' : ''); b.setAttribute('aria-pressed', String(n.id === state.selected)); b.style.setProperty('--node-color', sectors[n.sector]?.color || '#a798ef'); const a = document.createElement('span'); a.className = 'result-avatar'; a.textContent = n.initial; const body = document.createElement('span'), title = document.createElement('strong'); title.textContent = n.name; const small = document.createElement('small'); small.textContent = n.city || (sectors[n.sector]?.name || ''); body.append(title, small); b.append(a, body); b.addEventListener('click', () => select(n.id, { focus: true })); return b; }));
    $('#empty-results').hidden = items.length !== 0; list.setAttribute('aria-label', 'نتائج المؤسسات: ' + fmt(items.length)); $('#reset-filters').hidden = state.sector === 'all' && !state.query; return items;
  }
  function updateUI() {
    if (!state.selected || !byId[state.selected]) { setProfile(false); updateResults(); dirty = true; return; }
    const n = byId[state.selected], links = connections(n.id), color = sectors[n.sector]?.color || '#a798ef';
    $('#profile-name').textContent = n.name;
    $('#profile-avatar').textContent = n.initial;
    $('#profile-avatar').style.cssText = `color:${color};border-color:${color}66;background:${color}0d`;
    const sectorEl = $('#profile-sector'); if (sectorEl) sectorEl.textContent = sectors[n.sector]?.name || '';
    const cityEl = $('#profile-city'); if (cityEl) cityEl.textContent = n.city || '';
    const locEl = $('#profile-location'); if (locEl) locEl.hidden = !n.city;
    const viewEl = $('#profile-view'); if (viewEl) viewEl.setAttribute('href', (institutionHref ? institutionHref(n.id) : `/institutions/${n.id}`));
    $('#connections').replaceChildren(...links.map((other: any) => { const b = document.createElement('button'); b.textContent = other.short; b.addEventListener('click', () => select(other.id)); return b; }));
    const connHeading = $('#connections-count'); if (connHeading) connHeading.textContent = fmt(links.length);
    $('#reopen-name').textContent = n.short;
    const connected = new Set(links.map((x: any) => x.id));
    for (const item of institutions) { const el = nodeElements.get(item.id)!, visible = matches(item); el.classList.toggle('is-selected', item.id === n.id); el.classList.toggle('is-connected', connected.has(item.id)); el.classList.toggle('filtered-out', !visible); el.setAttribute('aria-pressed', String(item.id === n.id)); el.setAttribute('aria-hidden', String(!visible)); el.tabIndex = visible ? 0 : -1; }
    $$('.sector').forEach(b => { const active = b.dataset.sector === state.sector; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); });
    updateResults(); dirty = true;
  }
  function applyFilters() { const items = institutions.filter(matches); if (items.length && !items.some((n: any) => n.id === state.selected)) state.selected = items[0].id; if (!items.length) setProfile(false); updateUI(); }
  function resetFilters() { state.query = ''; state.sector = 'all'; $('#search').value = ''; applyFilters(); }
  function zoom(value: number) { target.zoom = Math.max(.6, Math.min(2.8, value)); $('#zoom-value').textContent = Math.round(target.zoom * 100) + '%'; $('#zoom-in').disabled = target.zoom >= 2.8; $('#zoom-out').disabled = target.zoom <= .6; dirty = true; }
  function resetView() { target.yaw = -.28; target.pitch = 1.06; target.panX = 0; target.panY = 0; state.focused = false; zoom(1); }
  function focusSelected() { if (!state.selected || !byId[state.selected]) return; const p = projection(byId[state.selected].world), nextZoom = Math.max(target.zoom, 1.35), ratio = nextZoom / camera.zoom; target.panX = -(p.x - centerX - camera.panX) * ratio; target.panY = (mobile() ? Math.max(170, height * .27) - centerY : 0) - (p.y - centerY - camera.panY) * ratio; state.focused = true; zoom(nextZoom); dirty = true; }
  let noticeTimer: any; function notice(message: string) { $('#map-notice').textContent = message; $('#map-notice').hidden = false; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => $('#map-notice').hidden = true, 2600); }
  function setMotion(moving: boolean) { state.moving = moving; document.body.classList.toggle('motion-off', !moving); $('#toggle-motion').textContent = moving ? 'Ⅱ' : '▷'; $('#toggle-motion').setAttribute('aria-label', moving ? 'إيقاف الحركة' : 'تشغيل الحركة'); $('#toggle-motion').setAttribute('aria-pressed', String(!moving)); dirty = true; }

  // ---- bindings (tracked for cleanup) ----
  const cleanups: Array<() => void> = [];
  const on = (el: any, type: string, fn: any, opts?: any) => { if (!el) return; el.addEventListener(type, fn, opts); cleanups.push(() => el.removeEventListener(type, fn, opts)); };

  on($('#search'), 'input', (e: any) => { state.query = normalize(e.target.value.trim()); if (state.query) setDirectory(true); applyFilters(); });
  $$('.sector').forEach(b => on(b, 'click', () => { state.sector = b.dataset.sector; applyFilters(); }));
  on($('#reset-filters'), 'click', resetFilters);
  on($('#empty-reset'), 'click', resetFilters);
  on($('#nav-directory'), 'click', () => setDirectory(!state.directory));
  on($('#close-directory'), 'click', () => setDirectory(false));
  on($('#nav-galaxy'), 'click', () => { setDirectory(false); setProfile(false); resetView(); });
  on($('#zoom-in'), 'click', () => zoom(target.zoom + .2));
  on($('#zoom-out'), 'click', () => zoom(target.zoom - .2));
  on($('#reset-view'), 'click', resetView);
  on($('#toggle-motion'), 'click', () => setMotion(!state.moving));
  on($('#focus-institution'), 'click', focusSelected);
  on($('#profile-collapse'), 'click', () => setProfile(false));
  on($('#reopen-profile'), 'click', () => setProfile(true));
  on($('#profile-view'), 'click', (e: any) => { e.preventDefault(); if (state.selected) { if (onViewProfile) onViewProfile(state.selected); else location.href = (institutionHref ? institutionHref(state.selected) : `/institutions/${state.selected}`); } });
  on($('#fullscreen'), 'click', async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); else notice('يمكنك توسيع نافذة المتصفح لعرض أكبر.'); } catch { notice('يمكنك توسيع نافذة المتصفح لعرض أكبر.'); } });
  on(document, 'fullscreenchange', () => { $('#fullscreen').setAttribute('aria-label', document.fullscreenElement ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'); resize(); });

  const pointers = new Map<number, any>(); let dragStart: any = null, pinchStart: any = null;
  on(universe, 'pointerdown', (e: any) => { if (e.target.closest('button') || e.button !== 0) return; universe.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); dragging = true; state.focused = false; universe.classList.add('dragging'); if (pointers.size === 1) dragStart = { x: e.clientX, y: e.clientY, yaw: target.yaw, pitch: target.pitch }; else if (pointers.size === 2) { const p = [...pointers.values()]; pinchStart = { distance: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), zoom: target.zoom }; } });
  on(universe, 'pointermove', (e: any) => { if (!pointers.has(e.pointerId)) return; pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pointers.size === 2 && pinchStart) { const p = [...pointers.values()]; zoom(pinchStart.zoom * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / pinchStart.distance); } else if (pointers.size === 1 && dragStart) { target.yaw = dragStart.yaw + (e.clientX - dragStart.x) * .004; target.pitch = Math.max(.48, Math.min(1.38, dragStart.pitch + (e.clientY - dragStart.y) * .0025)); dirty = true; } });
  const stopDrag = (e: any) => { pointers.delete(e.pointerId); if (!pointers.size) { dragging = false; dragStart = null; pinchStart = null; universe.classList.remove('dragging'); } else if (pointers.size === 1) { const p = [...pointers.values()][0]; dragStart = { ...p, yaw: target.yaw, pitch: target.pitch }; pinchStart = null; } };
  on(universe, 'pointerup', stopDrag); on(universe, 'pointercancel', stopDrag);
  on(universe, 'wheel', (e: any) => { e.preventDefault(); zoom(target.zoom * Math.exp(-e.deltaY * .0012)); }, { passive: false });
  universe.tabIndex = 0; universe.setAttribute('aria-label', 'مجرة تفاعلية. استخدم مفاتيح الاتجاهات للدوران، وزري زائد وناقص للتقريب.');
  on(universe, 'keydown', (e: any) => { if (e.target.closest('button')) return; if (e.key === 'ArrowLeft') { target.yaw -= .15; e.preventDefault(); } else if (e.key === 'ArrowRight') { target.yaw += .15; e.preventDefault(); } else if (e.key === 'ArrowUp') { target.pitch = Math.max(.48, target.pitch - .1); e.preventDefault(); } else if (e.key === 'ArrowDown') { target.pitch = Math.min(1.38, target.pitch + .1); e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoom(target.zoom + .2); else if (e.key === '-') zoom(target.zoom - .2); else if (e.key === 'Home') resetView(); dirty = true; });
  on(document, 'keydown', (e: any) => { const writing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || ''); if (e.key === '/' && !writing && !$('dialog[open]')) { e.preventDefault(); $('#search').focus(); } if (e.key === 'Escape' && !$('dialog[open]')) { setDirectory(false); } });

  let lastFocus: any; const show = (d: any) => { lastFocus = document.activeElement; d.showModal(); }, closeD = (d: any) => d.close();
  $$('dialog').forEach(d => { on(d, 'close', () => { lastFocus?.focus(); dirty = true; }); on(d, 'click', (e: any) => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeD(d); }); $$('[data-close]', d).forEach(b => on(b, 'click', () => closeD(d))); });
  $$('[data-about]').forEach(b => on(b, 'click', () => show($('#about-dialog'))));

  on($('#open-tools'), 'click', () => { setDirectory(!state.directory); if (state.directory) $('#search').focus(); });
  on($('#close-tools'), 'click', () => setDirectory(false));

  const onJourneyStart = () => { resetFilters(); setDirectory(false); setProfile(false); resetView(); dirty = true; };
  const onJourneyReveal = () => { dirty = true; };
  on(window, 'majarra:journey-start', onJourneyStart);
  on(window, 'majarra:journey-reveal', onJourneyReveal);
  const reducedMq = matchMedia('(prefers-reduced-motion: reduce)');
  on(reducedMq, 'change', (e: any) => setMotion(!e.matches));
  on(document, 'visibilitychange', () => { hidden = document.hidden; if (!hidden) { lastTime = 0; dirty = true; } });
  on(window, 'resize', resize);

  resize();
  updateUI();
  setProfile(state.profile);
  setMotion(state.moving);
  rafId = requestAnimationFrame(render);

  return () => {
    destroyed = true;
    cancelAnimationFrame(rafId);
    clearTimeout(noticeTimer);
    for (const c of cleanups) { try { c(); } catch {} }
    document.body.classList.remove('directory-open', 'profile-open', 'motion-off');
  };
}
