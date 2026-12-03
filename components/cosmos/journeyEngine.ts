// @ts-nocheck
/* eslint-disable */
// ============================================================
// Cosmos journey engine — faithful port of the reference journey.js
// The cinematic intro: Earth (WebGL) retreating into deep space and
// arriving at the galaxy. Adapted to run against a root element with
// a cleanup function. Earth texture served from /cosmos/.
// ============================================================

export interface InitJourneyOptions {
  root: HTMLElement;
}

export function initJourney({ root }: InitJourneyOptions): () => void {
  const layer = root.querySelector('#cinema') as any;
  const space = root.querySelector('#journey-space') as any, earth = root.querySelector('#journey-earth') as any;
  if (!layer || !space || !earth) return () => {};
  const ctx = space.getContext('2d', { alpha: false });
  const skip = root.querySelector('#skip-journey') as any, replay = root.querySelector('#replay-journey') as any;
  const progress = root.querySelector('.journey-progress i') as any;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let width = innerWidth, height = innerHeight, dpr = 1, running = false, revealed = false, elapsed = 0, last = 0, raf = 0, gl: any = null, earth2d: any = null, planetBitmap: any = null, ready = false, hasSkipped = false, destroyed = false;
  let tex: any = null, program: any = null, uniforms: any = {};
  const image = new Image();
  const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = (a: number, b: number, t: number) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  let seed = 872133;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const stars = Array.from({ length: 650 }, () => ({ x: rand() * 2 - 1, y: rand() * 2 - 1, z: .3 + rand() * .7, r: rand() < .03 ? 1.4 : .3 + rand() * .7, a: .15 + rand() * .55 }));
  const islands = Array.from({ length: 20 }, (_, i) => ({ x: (rand() * 2 - 1) * .7, y: (rand() * 2 - 1) * .7, s: .07 + rand() * .12, angle: rand() * 6.28, tint: i % 3 }));
  function makeGalaxy(tint: number) {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!;
    g.save(); g.translate(512, 512); g.rotate(-.25); g.scale(1, .55);
    let glow = g.createRadialGradient(0, 0, 0, 0, 0, 470); glow.addColorStop(0, 'rgba(203,184,231,.30)'); glow.addColorStop(.3, 'rgba(126,104,175,.10)'); glow.addColorStop(1, 'rgba(70,75,136,0)'); g.fillStyle = glow; g.fillRect(-500, -500, 1000, 1000);
    for (let arm = 0; arm < 3; arm++) { g.beginPath(); for (let r = 35; r < 445; r += 3) { const a = arm * 2.094 + r * .015; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (r === 35) g.moveTo(x, y); else g.lineTo(x, y); } g.lineWidth = 30; g.strokeStyle = 'rgba(106,88,166,.035)'; g.shadowColor = 'rgba(148,124,203,.3)'; g.shadowBlur = 20; g.stroke(); }
    g.shadowBlur = 0; g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7500; i++) { const core = i < 1400; const r = core ? Math.pow(rand(), 1.7) * 110 : 30 + Math.pow(rand(), .78) * 410; const a = core ? rand() * 6.283 : Math.floor(rand() * 3) * 2.094 + r * .015 + (rand() - .5) * .23; const x = Math.cos(a) * r + (rand() - .5) * 8, y = Math.sin(a) * r + (rand() - .5) * 8; const sz = core ? .6 + rand() * 1.1 : .5 + rand() * 1.3; const alpha = core ? .4 + rand() * .5 : .25 + rand() * .55; g.fillStyle = core ? `rgba(247,229,211,${alpha})` : tint === 1 ? `rgba(136,174,220,${alpha})` : `rgba(182,157,226,${alpha})`; g.fillRect(x, y, sz, sz); }
    glow = g.createRadialGradient(0, 0, 0, 0, 0, 58); glow.addColorStop(0, 'rgba(255,240,218,.55)'); glow.addColorStop(.2, 'rgba(242,212,197,.18)'); glow.addColorStop(1, 'rgba(221,192,240,0)'); g.fillStyle = glow; g.fillRect(-70, -70, 140, 140); g.restore(); return c;
  }
  const galaxies = [makeGalaxy(0), makeGalaxy(1), makeGalaxy(2)];
  function setupGL() {
    try {
      gl = earth.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: true, preserveDrawingBuffer: false });
      if (!gl) return false;
      const vs = `attribute vec2 position; void main(){gl_Position=vec4(position,0.0,1.0);}`;
      const fs = `precision highp float;
uniform vec2 resolution; uniform float distance; uniform float rotation; uniform float fade; uniform sampler2D surface;
const float PI=3.141592653589793;
void main(){
 vec2 p=(gl_FragCoord.xy/resolution)*2.0-1.0; p.x*=resolution.x/resolution.y;
 vec3 origin=vec3(0.0,0.0,distance); vec3 ray=normalize(vec3(p*.49,-1.0));
 float b=dot(origin,ray); float h=b*b-dot(origin,origin)+1.0;
 vec3 light=normalize(vec3(-.65,.38,1.0));
 if(h>0.0){
  float t=-b-sqrt(h); vec3 n=normalize(origin+ray*t); vec3 view=normalize(origin-n);
  float c=cos(rotation),s=sin(rotation);vec3 rotated=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);
  vec2 uv=vec2(atan(rotated.z,rotated.x)/(2.0*PI)+.5,asin(clamp(rotated.y,-1.0,1.0))/PI+.5);
  vec3 base=texture2D(surface,uv).rgb; base=pow(base,vec3(.84));
  float sun=dot(n,light); float diffuse=pow(max(sun,0.0),.7);
  vec3 col=base*(.025+diffuse*1.3);
  float ocean=smoothstep(.01,.15,base.b-base.r); float shine=pow(max(dot(reflect(-light,n),view),0.0),45.0);
  col+=vec3(.55,.68,.85)*shine*.35*ocean;
  float rim=pow(1.0-max(dot(n,view),0.0),3.3);col+=vec3(.12,.42,1.0)*rim*max(.08,sun+.3)*.9;
  float edge=smoothstep(0.0,.02,sqrt(h));gl_FragColor=vec4(col,fade*edge);
 }else{
  float closest=length(origin+ray*(-b));float halo=exp(-max(0.0,closest-1.0)*47.0)*.4;
  vec3 n=normalize(origin+ray*(-b));halo*=max(.1,dot(n,light)+.3);
  if(closest>1.13)halo=0.0;gl_FragColor=vec4(.12,.4,.95,halo*fade);
 }
}`;
      const compile = (type: any, src: string) => { const shader = gl.createShader(type); gl.shaderSource(shader, src); gl.compileShader(shader); if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Earth shader unavailable'); return shader; };
      program = gl.createProgram(); gl.attachShader(program, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Earth renderer unavailable'); gl.useProgram(program);
      const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); const pos = gl.getAttribLocation(program, 'position'); gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
      for (const name of ['resolution', 'distance', 'rotation', 'fade', 'surface']) uniforms[name] = gl.getUniformLocation(program, name);
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.uniform1i(uniforms.surface, 0); return true;
    } catch { gl = null; return false; }
  }
  function bakePlanet() {
    const source = document.createElement('canvas'); source.width = image.naturalWidth; source.height = image.naturalHeight; const sc = source.getContext('2d')!; sc.drawImage(image, 0, 0); const pixels = sc.getImageData(0, 0, source.width, source.height).data;
    const sphere = document.createElement('canvas'); const size = 500; sphere.width = sphere.height = size; const sc2 = sphere.getContext('2d')!, out = sc2.createImageData(size, size); const angle = 1.26, c = Math.cos(angle), s = Math.sin(angle);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const nx = (x - size / 2) / (size / 2), ny = -(y - size / 2) / (size / 2), r = nx * nx + ny * ny; if (r > 1) continue; const nz = Math.sqrt(1 - r), rx = c * nx + s * nz, rz = -s * nx + c * nz, u = ((Math.atan2(rz, rx) / (Math.PI * 2) + .5) % 1 + 1) % 1, v = .5 - Math.asin(ny) / Math.PI; const ix = Math.min(source.width - 1, Math.floor(u * source.width)), iy = Math.min(source.height - 1, Math.floor(v * source.height)), j = (iy * source.width + ix) * 4, i = (y * size + x) * 4; const light = Math.max(0, -.52 * nx + .3 * ny + .8 * nz), brightness = .035 + Math.pow(light, .7) * 1.2, rim = Math.pow(1 - nz, 3) * Math.max(.1, light) * .65; out.data[i] = Math.min(255, pixels[j] * brightness + rim * 30); out.data[i + 1] = Math.min(255, pixels[j + 1] * brightness + rim * 90); out.data[i + 2] = Math.min(255, pixels[j + 2] * brightness + rim * 230); out.data[i + 3] = Math.min(255, (1 - r) * 15000); }
    sc2.putImageData(out, 0, 0); return sphere;
  }
  function setupFallback() {
    const old = earth.getContext('2d'); if (old) earth2d = old; else { const replacement = document.createElement('canvas'); replacement.id = 'journey-earth'; earth.replaceWith(replacement); earth2d = replacement.getContext('2d'); }
    planetBitmap = bakePlanet();
  }
  function resize() { width = innerWidth; height = innerHeight; dpr = Math.min(devicePixelRatio || 1, 1.5); space.width = Math.round(width * dpr); space.height = Math.round(height * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); const ec = earth2d?.canvas || earth; ec.width = Math.round(width * dpr); ec.height = Math.round(height * dpr); if (gl) gl.viewport(0, 0, ec.width, ec.height); else if (earth2d) earth2d.setTransform(dpr, 0, 0, dpr, 0, 0); }
  function drawEarth(t: number) {
    const initialDistance = Math.max(2.95, Math.sqrt(1 + Math.pow(height / (.49 * .76 * Math.min(width, height)), 2)));
    const retreat = smooth(2.0, 6.1, t), distance = initialDistance * Math.exp(retreat * Math.log(210 / initialDistance)), fade = (1 - smooth(5.0, 6.8, t)) * smooth(0, .7, t);
    if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (fade > 0) { gl.useProgram(program); gl.uniform2f(uniforms.resolution, earth.width, earth.height); gl.uniform1f(uniforms.distance, distance); gl.uniform1f(uniforms.rotation, 1.25 + t * .028); gl.uniform1f(uniforms.fade, fade); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    else if (earth2d) { earth2d.clearRect(0, 0, width, height); if (fade > 0 && planetBitmap) { const r = height / (2 * .49 * Math.sqrt(distance * distance - 1)); const glow = earth2d.createRadialGradient(width / 2, height / 2, r * .99, width / 2, height / 2, r * 1.09); glow.addColorStop(0, '#227ae955'); glow.addColorStop(1, '#227ae900'); earth2d.globalAlpha = fade; earth2d.fillStyle = glow; earth2d.fillRect(width / 2 - r * 1.1, height / 2 - r * 1.1, r * 2.2, r * 2.2); earth2d.drawImage(planetBitmap, width / 2 - r, height / 2 - r, r * 2, r * 2); earth2d.globalAlpha = 1; } }
  }
  function drawGalaxy(sprite: any, x: number, y: number, size: number, angle: number, alpha: number) { if (alpha <= 0 || size < 1) return; ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.globalAlpha = alpha; ctx.drawImage(sprite, -size / 2, -size / 2, size, size); ctx.restore(); }
  function drawSpace(t: number) {
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#02040a'; ctx.fillRect(0, 0, width, height);
    const lift = smooth(1.7, 6.5, t), cx = width * .5, cy = height * .5;
    for (const star of stars) { const expansion = 1 + lift * .22, drift = t * .003 * star.z, x = cx + star.x * width * .6 * expansion + drift * width * .04, y = cy + star.y * height * .6 * expansion; if (x < 0 || x > width || y < 0 || y > height) continue; ctx.fillStyle = `rgba(202,215,243,${star.a * (.35 + lift * .65)})`; const r = star.r * (.6 + star.z * .5); ctx.fillRect(x, y, r, r); }
    const max = Math.min(width * 1.6, height * 1.75);
    const homeAlpha = smooth(4.7, 6.4, t) * (1 - smooth(10.0, 11.4, t)), zoomOut = smooth(6.4, 10.0, t), homeSize = max * Math.exp(-zoomOut * 2.8);
    drawGalaxy(galaxies[0], cx, cy, homeSize, -.15 + t * .006, homeAlpha);
    const clusterAlpha = smooth(7.1, 9.4, t) * (1 - smooth(10.5, 12.0, t)), pull = smooth(7.1, 10, t), approach = smooth(10.0, 12.3, t);
    for (const island of islands) { const scale = (2.4 - pull * 1.4) * (1 + approach * 4.5), x = cx + island.x * width * scale, y = cy + island.y * height * scale, s = height * island.s * (.3 + pull * .7) * (1 + approach * 1.8); drawGalaxy(galaxies[island.tint], x, y, s, island.angle, clusterAlpha * .8); }
    const destinationAlpha = smooth(8.5, 10.1, t), arrival = smooth(10.0, 12.2, t), dx = mix(width * .73, width * .5, arrival), dy = mix(height * .64, height * .54, arrival), ds = mix(height * .15, max, Math.pow(arrival, 1.3));
    drawGalaxy(galaxies[1], dx, dy, ds, -.02, destinationAlpha);
    ctx.globalAlpha = 1;
  }
  function setPhase(phase: string) { if (layer.dataset.phase !== phase) layer.dataset.phase = phase; }
  function reveal() { if (revealed) return; revealed = true; document.body.classList.remove('cinema-playing'); document.body.classList.add('cinema-revealing'); setPhase('unfolding'); window.dispatchEvent(new Event('majarra:journey-reveal')); }
  function finish() { running = false; cancelAnimationFrame(raf); document.body.classList.remove('cinema-playing', 'cinema-revealing'); document.body.classList.add('scene-arrived'); layer.hidden = true; setPhase('ready'); progress.style.width = '100%'; window.dispatchEvent(new Event('majarra:journey-reveal')); }
  function frame(now: number) { if (!running || destroyed) return; const dt = last ? Math.min(100, now - last) : 0; last = now; if (!document.hidden) elapsed += dt; const t = elapsed / 1000; drawSpace(t); drawEarth(t); progress.style.width = clamp(t / 14) * 100 + '%'; if (t < 2) setPhase('earth'); else if (t < 6.6) setPhase('departing'); else if (t < 11.8) setPhase('galaxies'); if (t >= 11.8) reveal(); if (t >= 14) { finish(); return; } raf = requestAnimationFrame(frame); }
  function start() { if (!ready || destroyed) return; hasSkipped = false; cancelAnimationFrame(raf); running = true; revealed = false; elapsed = 0; last = 0; layer.hidden = false; progress.style.width = '0'; document.body.classList.remove('scene-arrived', 'cinema-revealing'); document.body.classList.add('cinema-playing'); window.dispatchEvent(new Event('majarra:journey-start')); setPhase('earth'); resize(); raf = requestAnimationFrame(frame); }

  const onSkip = () => { hasSkipped = true; finish(); };
  const onResize = () => resize();
  const onReduced = (e: any) => { if (e.matches) finish(); };
  skip?.addEventListener('click', onSkip);
  replay?.addEventListener('click', start);
  window.addEventListener('resize', onResize);
  reduced.addEventListener('change', onReduced);
  image.onload = () => { if (destroyed) return; try { if (!setupGL()) setupFallback(); ready = true; resize(); if (reduced.matches || hasSkipped) finish(); else start(); } catch { ready = true; finish(); } };
  image.onerror = () => { ready = true; finish(); };
  image.src = '/cosmos/earth-atmosphere.jpg'; resize();

  return () => {
    destroyed = true; running = false;
    cancelAnimationFrame(raf);
    image.onload = null; image.onerror = null;
    skip?.removeEventListener('click', onSkip);
    replay?.removeEventListener('click', start);
    window.removeEventListener('resize', onResize);
    reduced.removeEventListener('change', onReduced);
    document.body.classList.remove('cinema-playing', 'cinema-revealing', 'scene-arrived');
  };
}
