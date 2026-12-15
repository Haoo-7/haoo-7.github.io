// The animation starts only after the subscription request is accepted.
const $ = (s) => document.querySelector('.subscription ' + s);
const form = $('form'),
  input = $('#email'),
  hint = $('#hint');
const canvas = document.querySelector('#flight'),
  ctx = canvas.getContext('2d'),
  paper = $('.texture');
const receipt = $('.receipt'),
  reduce = matchMedia('(prefers-reduced-motion: reduce)');
const pi = Math.PI,
  cos = Math.cos,
  sin = Math.sin;
const clamp = (x) => Math.max(0, Math.min(x, 1));
const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
const mix = (a, b, r) => a + r * (b - a);
let busy = false,
  frameId = 0,
  w,
  h,
  cx,
  cy,
  scale,
  angle,
  faces,
  front,
  back,
  started;
const second = Math.tan(pi / 8),
  spine = 0.106;
function texture(side) {
  const c = document.createElement('canvas'),
    density = Math.max(1.75, scale);
  c.width = Math.round(w * density);
  c.height = Math.round(h * density);
  const g = c.getContext('2d');
  g.scale(density, density);
  g.fillStyle = '#faf9f6';
  g.fillRect(0, 0, w, h);
  if (side === 'back') {
    g.drawImage(paper, 0, paper.naturalHeight * 0.52, paper.naturalWidth, paper.naturalHeight * 0.48, 0, 0, w, h);
    return c;
  }
  if (h > w) {
    const tw = w * 1.6;
    g.drawImage(paper, 0, h - tw / 1.5, tw, tw / 1.5);
    const iw = (w / 1.26) * 1.5;
    g.drawImage(paper, w - iw, 0, iw, iw / 1.5);
  } else g.drawImage(paper, 0, 0, w, h);
  const bounds = form.getBoundingClientRect();
  function rect(e) {
    const r = e.getBoundingClientRect();
    return { x: r.x - bounds.x, y: r.y - bounds.y, w: r.width, h: r.height };
  }
  function write(selector, text, color) {
    const el = $(selector),
      style = getComputedStyle(el),
      box = rect(el);
    g.save();
    g.fillStyle = color || style.color;
    g.textBaseline = 'middle';
    g.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ');
    if ('letterSpacing' in g) g.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    if (selector === '.salute' || selector === '.salute em') {
      const marker = document.createElement('span');
      marker.style.display = 'inline-block';
      marker.style.width = '0';
      marker.style.height = '0';
      el.prepend(marker);
      const baseline = rect(marker).y;
      marker.remove();
      g.textBaseline = 'alphabetic';
      g.fillText(text || el.textContent, box.x, baseline);
      g.restore();
      return;
    }
    const size = parseFloat(style.fontSize),
      leading = parseFloat(style.lineHeight) || size * 1.25;
    let line = '',
      y = box.y + Math.min(leading, box.h) / 2;
    if (selector === '.from' && box.h > leading * 1.5) {
      g.fillText('FROM HAOO ·', box.x, y);
      g.fillText('GUANGZHOU', box.x, y + leading);
      g.restore();
      return;
    }
    if (text && selector === 'input') y = box.y + box.h / 2;
    g.beginPath();
    g.rect(box.x - 2, box.y - size * 0.2, box.w + 5, box.h + size * 0.4);
    g.clip();
    for (const char of text || el.textContent) {
      if (g.measureText(line + char).width > box.w + 2 && box.h > 1.5 * leading) {
        g.fillText(line, box.x, y);
        line = '';
        y += leading;
      }
      line += char;
    }
    g.fillText(line, box.x, y);
    g.restore();
  }
  write('.from', $('.from').textContent.toUpperCase());
  write('.salute', 'Dear');
  write('.salute em');
  write('.offer');
  if ($('label').offsetWidth) write('label');
  write('input', input.value || input.placeholder, input.value ? '#121212' : '#696964');
  write('.aside');
  const field = rect($('.line')),
    button = rect($('.letter-send'));
  g.fillStyle = '#121212';
  g.fillRect(field.x, field.y + field.h - 1, field.w, 1);
  g.fillRect(button.x, button.y, button.w, button.h);
  write('.letter-send span', 'SEND', '#fff');
  for (const [sel, sw, sh] of [
    ['.sign', 130, 54],
    ['.letter-send svg', 32, 30],
  ]) {
    const svg = $(sel),
      box = rect(svg);
    if (!box.w) continue;
    g.save();
    g.translate(box.x + box.w / 2, box.y + box.h / 2);
    if (sel === '.sign') g.rotate((-5 * pi) / 180);
    g.scale(svg.clientWidth / sw, svg.clientHeight / sh);
    g.translate(-sw / 2, -sh / 2);
    g.strokeStyle = sel === '.sign' ? '#171715' : '#fff';
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const path of svg.querySelectorAll('path')) {
      g.lineWidth = +(path.getAttribute('stroke-width') || 1.55);
      g.stroke(new Path2D(path.getAttribute('d')));
    }
    g.restore();
  }
  return c;
}
// A material point is measured from the nose down the spine (u) and out to the edge (v).
// Each rotating crease is an actual hinge. Keep original paper coordinates for the print.
function hinge([u, v, z], slope, a) {
  const k = 1 / Math.hypot(1, slope),
    along = (u + slope * v) * k,
    distance = (v - slope * u) * k;
  const out = distance * cos(a) - z * sin(a);
  return [(along - out * slope) * k, (along * slope + out) * k, distance * sin(a) + z * cos(a)];
}
// On tall stationery, turn the extra top and bottom margins under before
// folding the nose. Keep the full sheet as the source for every panel.
function tuck([u, v, z], a) {
  const crease = w * 0.35,
    d = v - crease;
  return [u, crease + d * cos(a) - z * sin(a), d * sin(a) + z * cos(a)];
}
function panels() {
  let pieces = [
    {
      verts: [
        [0, 0],
        [w, 0],
        [w, h / 2],
        [0, h / 2],
      ],
      folds: [],
    },
  ];
  for (const slope of [null, 1, second, spine]) {
    const next = [];
    for (const piece of pieces) {
      const { verts, folds } = piece;
      function distance(pt) {
        let p = [...pt, 0];
        if (slope === null) return p[1] - w * 0.35;
        if (folds[0]) p = tuck(p, -pi);
        if (folds[1]) p = hinge(p, 1, pi);
        if (folds[2]) p = hinge(p, second, pi);
        return p[1] - slope * p[0];
      }
      for (const outer of [false, true]) {
        const poly = [];
        for (let i = 0; i < verts.length; i++) {
          const a = verts[i],
            b = verts[(i + 1) % verts.length],
            d = distance(a),
            e = distance(b);
          if (outer ? d >= -1e-6 : d <= 1e-6) poly.push(a);
          if (d * e < 0 && Math.abs(d) > 1e-6 && Math.abs(e) > 1e-6)
            poly.push([mix(a[0], b[0], d / (d - e)), mix(a[1], b[1], d / (d - e))]);
        }
        if (poly.length > 2) next.push({ verts: poly, folds: [...folds, outer] });
      }
    }
    pieces = next;
  }
  return [-1, 1].flatMap((sign) => pieces.map((p) => ({ ...p, sign })));
}
// A single pen line winds through the lettering. The little crossbars and dots
// are separate strokes, with their own lifts of the pen.
const lettering = [
  'M 4 105 C 34 100 47 34 94 23 C 134 14 124 70 91 97 C 63 120 33 108 47 69 C 60 33 100 11 110 31 C 118 48 91 64 84 54 C 74 39 95 46 105 59 C 116 73 125 74 139 62',
  'M 139 62 C 161 44 177 13 167 13 C 153 12 138 58 127 92 C 115 128 111 148 117 144 C 125 140 143 100 129 86 C 141 89 163 76 177 59 C 193 42 211 11 200 11 C 187 11 170 59 161 91 C 150 128 145 147 151 144 C 158 140 177 99 163 86 C 176 94 199 75 209 65',
  'M 116 71 Q 152 64 194 65',
  'M 220 86 Q 232 78 243 65 C 234 85 216 119 248 98 Q 260 89 270 75 L 291 34 C 273 65 241 133 289 93 L 303 79',
  'M 249 49 l 1.2 -2.2',
  'M 256 65 Q 276 62 308 61',
  'M 352 75 C 354 58 332 64 319 83 C 307 101 316 114 335 97 Q 347 86 356 67 C 346 90 329 146 304 148 C 288 149 301 130 329 115 Q 357 99 373 79',
  'M 386 68 C 378 65 361 83 361 97 C 361 119 394 98 394 76 C 394 57 373 76 398 83 C 406 85 420 79 426 73 C 435 62 416 61 404 86 C 394 108 412 119 445 78',
  'M 445 78 C 459 62 459 55 451 64 C 442 75 469 89 450 103 C 435 115 424 99 438 98 C 448 98 454 109 477 86',
  'M 478 104 l 1 -1',
];
const inkCanvas = $('.hand'),
  ink = inkCanvas.getContext('2d');
const strokes = lettering.map((d, i) => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  const length = path.getTotalLength(),
    n = Math.ceil(length / 0.85);
  const points = Array.from({ length: n + 1 }, (_, j) => path.getPointAtLength((length * j) / n));
  return points.map(({ x, y }, j) => {
    const a = points[Math.max(0, j - 2)],
      b = points[Math.min(n, j + 2)];
    const pressure = (b.y - a.y - 0.18 * (b.x - a.x)) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
    const taper = 0.6 + 0.4 * Math.min(1, j / 10, (n - j) / 10);
    const weight =
      i === 4 || i === 9 ? 6 : (i === 2 || i === 5 ? 2.2 : 1.65 + 4.3 * smooth((pressure + 0.1) / 1.05)) * taper;
    return { x, y, weight };
  });
});
const penTimes = [0, 0.215, 0.487, 0.53, 0.65, 0.67, 0.704, 0.834, 0.936, 0.99, 1];
const inkStart = 2300,
  inkDuration = 1360,
  endTime = inkStart + inkDuration + 530;
let titleRect,
  previousProgress = 0;
function writeInk(progress) {
  ink.setTransform(3, 0, 0, 3, 0, 0);
  if (progress <= previousProgress) {
    ink.clearRect(0, 0, 500, 160);
    previousProgress = 0;
  }
  ink.strokeStyle = '#171716';
  ink.lineCap = 'round';
  for (let i = 0; i < strokes.length; i++) {
    if (progress <= penTimes[i]) break;
    if (previousProgress >= penTimes[i + 1]) continue;
    const pts = strokes[i];
    function sample(time) {
      const f = clamp((time - penTimes[i]) / (penTimes[i + 1] - penTimes[i]));
      return Math.ceil((pts.length - 1) * (0.6 * f + 0.4 * smooth(f)));
    }
    const last = sample(progress);
    for (let j = sample(previousProgress) + 1; j <= last; j++) {
      const a = pts[j - 1],
        b = pts[j];
      ink.beginPath();
      ink.lineWidth = b.weight;
      ink.moveTo(a.x + 8, a.y);
      ink.lineTo(b.x + 8, b.y);
      ink.stroke();
    }
  }
  previousProgress = progress;
}
const caption = $('.receipt p'),
  actions = $('.receipt .again');
function afterFlight(t) {
  const progress = clamp((t - inkStart) / inkDuration);
  if (t < inkStart) return;
  writeInk(progress);
  for (const [el, start] of [
    [caption, 0.865],
    [actions, 0.995],
  ]) {
    const amt = smooth((t - inkStart - inkDuration * start) / 460);
    el.style.opacity = amt;
    el.style.transform = 'translateY(' + (1 - amt) * 9 + 'px)';
  }
}

function paint(t) {
  afterFlight(t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (t > 3100) return;
  // The paper and camera stay at 1:1. Only hinge angles change during the folds.
  const crease = smooth((t - 80) / 1190),
    lift = smooth((t - 1130) / 675);
  const rise = smooth((t - 1490) / 470),
    launch = clamp((t - 1930) / 1170);
  const bank = 0.52 * rise - 0.16 * sin(pi * launch);
  const yaw = angle - 0.28 * rise - 0.21 * smooth(launch);
  const turn = 0.31 * rise + 0.085 * sin(launch * pi);
  const travel = launch * launch * (1.55 - 0.55 * launch);
  const x0 = cx + (innerWidth - cx + w * 0.72) * travel;
  const y0 = cy - h * 0.052 * rise - (cy + h * 0.32) * (0.36 * launch + 0.64 * travel);
  const tall = h > w * 0.7;
  const shape = faces.map(({ verts, sign, folds: [hem, tip, edge, wing] }) => {
    const margin = -pi * smooth((t - (sign > 0 ? 50 : 0)) / 290);
    const fold1 = pi * smooth((t - (sign > 0 ? 90 : 15) - (tall ? 290 : 0)) / (tall ? 405 : 585));
    const fold2 = pi * smooth((t - (sign > 0 ? 715 : 615) - (tall ? 110 : 0)) / (tall ? 450 : 560));
    const body = 1.412 * smooth((t - 1060) / 515);
    const flap = 1.2 * smooth((t - (sign > 0 ? 1290 : 1230)) / 485);
    function project(u, v) {
      let p = [u, v, 0];
      if (hem) p = tuck(p, margin);
      if (tip) p = hinge(p, 1, fold1);
      if (edge) p = hinge(p, second, fold2);
      if (wing) p = hinge(p, spine, -flap);
      p = hinge(p, 0, body);
      const length = w * 0.5 - p[0],
        y = sign * p[1] * cos(bank) - p[2] * sin(bank),
        z = sign * p[1] * sin(bank) + p[2] * cos(bank);
      const x = length * cos(turn) + z * sin(turn);
      return [x * cos(yaw) - y * sin(yaw), x * sin(yaw) + y * cos(yaw), z * cos(turn) - length * sin(turn)];
    }
    const [ox, oy, oz] = project(0, 0),
      [xx, xy, xz] = project(1, 0),
      [yx, yy, yz] = project(0, 1);
    const a = ox - xx,
      b = oy - xy,
      c = (yx - ox) * sign,
      d = (yy - oy) * sign;
    const nz = a * d - b * c,
      nx = b * (yz - oz) * sign - (oz - xz) * d,
      ny = (oz - xz) * c - a * (yz - oz) * sign;
    const light = Math.sign(nz) * (-0.32 * nx - 0.54 * ny + 0.78 * nz);
    let shade =
      Math.max(0, 0.78 - light) * 0.32 + (wing ? 0 : 0.105 * lift) + (edge ? 0.05 : 0) * smooth((t - 660) / 250);
    if (nz < 0) shade += 0.05;
    shade += lift * (wing ? (sign === 1 ? 0.14 : 0) : 0.34);
    const points = verts.map((v) => project(...v));

    return {
      points,
      matrix: [a, b, c, d, ox - a * w - (c * h) / 2, oy - b * w - (d * h) / 2],
      shade,
      nz,
      sign,
      wing,
      edge,
      tip,
      hem,
    };
  });
  // Order the stacked sheets at a closed fold, then use depth as the plane banks.
  shape.sort((a, b) => {
    const layers =
      (a.edge - b.edge) * 100 +
      (a.tip - b.tip) * (a.edge ? -1 : 1) * 10 +
      (b.hem - a.hem) * (a.tip !== a.edge ? -1 : 1);
    if (t < 1290) return layers * 10 + a.sign - b.sign;
    if (a.sign !== b.sign) return a.sign - b.sign;
    if (a.wing !== b.wing) return (a.wing - b.wing) * a.sign;
    return layers;
  });
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  // The first letter picks up the trail at the rear fold.
  if (t > 2100 && t < 3100) {
    // Track the rear of the spine, including when the bank reveals the far wing.
    const tx = x0 - w * 0.5 * cos(turn) * cos(yaw),
      ty = y0 - w * 0.5 * cos(turn) * sin(yaw);
    const unit = titleRect.width / 500;
    const x = titleRect.left + 12 * unit,
      y = titleRect.top + 105 * unit;
    const lead = smooth((t - 2100) / (inkStart - 2100)) * smooth((tx - x + 5 * unit) / (80 * unit));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#171716';
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = lead * 0.8 * (1 - smooth((t - inkStart) / 560));
    ctx.beginPath();
    ctx.moveTo(x, y);
    const left = Math.max(10, x - 66 * unit);
    // Turn the tail into the upstroke, leaving a clear margin at phone widths.
    ctx.bezierCurveTo(left, y + 11 * unit, left, Math.min(y - 76 * unit, ty - 85 * unit), tx, ty);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x0, y0);
  function outline(points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  // Cast onto the stationary sheet plane. The shadow lags the launch and softens with height.
  const clearance = rise + launch * 1.65;
  const offset = Math.ceil((innerWidth + w) * scale);
  ctx.save();
  ctx.translate(-offset / scale, 0);
  ctx.globalAlpha = (0.105 - 0.044 * rise) * (1 - smooth(launch / 0.74)) * smooth(t / 320);
  ctx.fillStyle = '#161510';
  ctx.beginPath();
  for (const { points } of shape) {
    const v =
      points[0][0] * (points[1][1] - points[2][1]) +
        points[1][0] * (points[2][1] - points[0][1]) +
        points[2][0] * (points[0][1] - points[1][1]) >
      0
        ? points
        : points.slice().reverse();
    v.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  ctx.shadowBlur = (5 + 18 * clearance) * scale;
  ctx.shadowColor = '#161510';
  ctx.shadowOffsetX = offset - scale * (4 * rise + travel * w * 0.28);
  ctx.shadowOffsetY = (3 + 36 * clearance + travel * h * 0.32) * scale;
  ctx.fill('nonzero');
  ctx.restore();
  for (const { points, matrix, shade, nz } of shape) {
    if (Math.abs(nz) < 0.001) continue;
    ctx.save();
    // Slightly overlap neighbouring triangles to hide subpixel gaps along unfolded seams.
    const margin = 0.74 / scale;
    const padded = points.map(([x, y], i) => {
      const normal = (j) => {
        const [u, v] = points[(i + j + points.length) % points.length],
          m = Math.hypot(u - x, v - y) || 1;
        return [((v - y) / m) * j, ((x - u) / m) * j];
      };
      const [a, b] = normal(1),
        [c, d] = normal(-1);
      const tangent =
        (points[(i + 1) % points.length][0] - x) * (points[(i + points.length - 1) % points.length][1] - y) -
        (points[(i + 1) % points.length][1] - y) * (points[(i + points.length - 1) % points.length][0] - x);
      const factor = (margin * Math.sign(tangent)) / Math.max(0.15, 1 + a * c + b * d);
      return [x + (a + c) * factor, y + (b + d) * factor];
    });
    outline(padded);
    ctx.clip();
    ctx.save();
    ctx.transform(...matrix);
    ctx.drawImage(nz > 0 ? front : back, 0, 0, w, h);
    if (nz > 0 && t > 640) {
      ctx.globalAlpha = 0.97 * smooth((t - 640) / 650);
      ctx.drawImage(back, 0, 0, w, h);
    }
    ctx.restore();
    if (shade > 0) {
      ctx.fillStyle = 'rgba(29,26,22,' + Math.min(0.53, shade) + ')';
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(45,43,40,' + 0.15 * crease + ')';
    ctx.lineWidth = 1.45;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
function finish() {
  cancelAnimationFrame(frameId);
  canvas.hidden = true;
  canvas.width = canvas.height = 1;
  front = back = null;
  form.style.visibility = 'hidden';
  receipt.hidden = false;
  receipt.inert = false;
  form.style.transform = '';
  if (ink) afterFlight(endTime);
  else {
    $('.receipt h2').textContent = 'Off it goes.';
    caption.style.opacity = actions.style.opacity = 1;
  }
  busy = false;
  $('.receipt h2').focus({ preventScroll: true });
}
export function reset() {
  if (busy) return;
  receipt.hidden = true;
  receipt.inert = true;
  form.style.visibility = '';
  hint.classList.remove('error');
  input.removeAttribute('aria-invalid');
}
function prepare() {
  const r = form.getBoundingClientRect();
  cx = r.x + r.width / 2;
  cy = r.y + r.height / 2;
  const mat = new DOMMatrix(getComputedStyle(form).transform);
  angle = Math.atan2(mat.b, mat.a);
  form.style.transform = 'none';
  const box = form.getBoundingClientRect();
  w = box.width;
  h = box.height;
  scale = Math.min(devicePixelRatio || 1, 2, 2100 / Math.max(innerWidth, innerHeight));
  canvas.width = Math.round(innerWidth * scale);
  canvas.height = Math.round(innerHeight * scale);
  front = texture('front');
  back = texture('back');
  faces = panels();
  form.style.transform = '';
  form.style.visibility = 'hidden';
  canvas.hidden = false;
  receipt.hidden = false;
  receipt.inert = true;
  writeInk(0);
  caption.style.opacity = actions.style.opacity = 0;
  titleRect = inkCanvas.getBoundingClientRect();
}
export async function fly() {
  if (busy) return;
  reset();
  busy = true;
  if (reduce.matches || !ctx || !ink) {
    finish();
    return;
  }
  try {
    await Promise.all([document.fonts.ready, paper.decode()]);
    if (!busy) return;
    prepare();
    started = performance.now();
    function draw(now) {
      if (!busy) return;
      if (now - started >= endTime || reduce.matches) {
        finish();
        return;
      }
      try {
        paint(now - started);
        frameId = requestAnimationFrame(draw);
      } catch {
        finish();
      }
    }
    draw(started);
  } catch {
    finish();
  }
}
window.addEventListener('resize', () => {
  if (!busy || canvas.hidden) return;
  if (Math.abs(canvas.width / scale - innerWidth) > 2) finish();
  else canvas.height = Math.round(innerHeight * scale);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && busy) finish();
});
