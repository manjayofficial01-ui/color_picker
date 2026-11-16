'use strict';
// ColorWheel v3.1.0 — popup / sidepanel / panel shared app

// ── Environment ──────────────────────────────────────────────────────────────
const IS_EXT = typeof chrome !== 'undefined' && !!(chrome.storage && chrome.storage.local);
const CONTEXT = document.body.dataset.context || 'popup';
const PANEL_SOURCE_WINDOW_ID = CONTEXT === 'panel'
  ? Number(new URLSearchParams(location.search).get('sourceWindowId'))
  : NaN;
const ColorCore = window.ColorCore;
if (!ColorCore) throw new Error('Color core failed to load');
const VALID_MODES = new Set(['analogous', 'monochromatic', 'triad', 'complementary', 'split', 'square', 'tetradic', 'compound', 'shades', 'custom']);
const VALID_CVD = new Set(['none', 'protanopia', 'deuteranopia', 'tritanopia']);

// ── Storage layer (chrome.storage.local, falls back to localStorage) ─────────
function stGet(defaults, cb) {
  if (IS_EXT) { chrome.storage.local.get(defaults, cb); return; }
  const out = {};
  for (const k in defaults) {
    try {
      const v = localStorage.getItem('cw_' + k);
      out[k] = v === null ? defaults[k] : JSON.parse(v);
    } catch (e) { out[k] = defaults[k]; }
  }
  cb(out);
}
function stSet(obj) {
  if (IS_EXT) { chrome.storage.local.set(obj); return; }
  for (const k in obj) {
    try { localStorage.setItem('cw_' + k, JSON.stringify(obj[k])); } catch (e) {}
  }
}

// ── Color Math ───────────────────────────────────────────────────────────────
function hexToRgb(hex) {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16)
  };
}
function rgbToHex(r, g, b) {
  const c = v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
function hexToHSL(hex) {
  let { r, g, b } = hexToRgb(hex);
  r /= 255; g /= 255; b /= 255;
  const cmin = Math.min(r, g, b), cmax = Math.max(r, g, b), d = cmax - cmin;
  let h = 0, s = 0, l = (cmax + cmin) / 2;
  if (d !== 0) {
    if (cmax === r) h = ((g - b) / d) % 6;
    else if (cmax === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60); if (h < 0) h += 360;
    s = d / (1 - Math.abs(2 * l - 1));
  }
  return { h, s: +(s * 100).toFixed(1), l: +(l * 100).toFixed(1) };
}
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  const toH = v => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return '#' + toH(r) + toH(g) + toH(b);
}
function rgbToCmyk(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const k = 1 - Math.max(r, g, b);
  if (k === 1) return { c: 0, m: 0, y: 0, k: 100 };
  return {
    c: Math.round(((1 - r - k) / (1 - k)) * 100),
    m: Math.round(((1 - g - k) / (1 - k)) * 100),
    y: Math.round(((1 - b - k) / (1 - k)) * 100),
    k: Math.round(k * 100)
  };
}
function srgbToLinear(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function linearToSrgb(c) { return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055); }
function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}
function contrastRatio(hex1, hex2) {
  const l1 = luminance(hex1), l2 = luminance(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function isValidHex(h) { return /^#[0-9A-Fa-f]{6}$/.test(h); }
function clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); }
function addH(h, d) { return (h + d + 360) % 360; }

// Color-blindness simulation (Machado et al. 2009, severity 1.0, linear RGB)
const CVD_MATRICES = {
  protanopia:   [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
  tritanopia:   [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900]
};
function simulateCvd(hex, type) {
  const m = CVD_MATRICES[type];
  if (!m) return hex;
  const { r, g, b } = hexToRgb(hex);
  const lr = srgbToLinear(r), lg = srgbToLinear(g), lb = srgbToLinear(b);
  return rgbToHex(
    linearToSrgb(clamp(m[0] * lr + m[1] * lg + m[2] * lb, 0, 1)),
    linearToSrgb(clamp(m[3] * lr + m[4] * lg + m[5] * lb, 0, 1)),
    linearToSrgb(clamp(m[6] * lr + m[7] * lg + m[8] * lb, 0, 1))
  );
}

// ── Harmonies ────────────────────────────────────────────────────────────────
function harmonies(hex, mode, customAngle) {
  const { h, s, l } = hexToHSL(hex);
  switch (mode) {
    case 'analogous':
      // 3 colors: base and adjacent hues (±30°)
      return [hslToHex(addH(h, -30), s, l), hex, hslToHex(addH(h, 30), s, l)];
    case 'monochromatic':
      // 3 colors: shade, base, and tint
      return [hslToHex(h, s, clamp(l - 24, 5, 95)), hex, hslToHex(h, s, clamp(l + 24, 5, 95))];
    case 'triad':
      // 3 colors: equilateral triangle on color wheel (0°, 120°, 240°)
      return [hex, hslToHex(addH(h, 120), s, l), hslToHex(addH(h, 240), s, l)];
    case 'complementary':
      // 2 colors: exact opposites (0°, 180°)
      return [hex, hslToHex(addH(h, 180), s, l)];
    case 'split':
      // 3 colors: base and two colors flanking its complement (0°, 150°, 210°)
      return [hex, hslToHex(addH(h, 150), s, l), hslToHex(addH(h, 210), s, l)];
    case 'square':
      // 4 colors: evenly spaced at 90° intervals (0°, 90°, 180°, 270°)
      return [hex, hslToHex(addH(h, 90), s, l), hslToHex(addH(h, 180), s, l), hslToHex(addH(h, 270), s, l)];
    case 'tetradic':
      // 4 colors: rectangular harmony of two complementary pairs (0°, 60°, 180°, 240°)
      return [hex, hslToHex(addH(h, 60), s, l), hslToHex(addH(h, 180), s, l), hslToHex(addH(h, 240), s, l)];
    case 'compound':
      // 4 colors: complementary-analogous combination (0°, 30°, 180°, 210°)
      return [hex, hslToHex(addH(h, 30), s, l), hslToHex(addH(h, 180), s, l), hslToHex(addH(h, 210), s, l)];
    case 'shades':
      // 5 colors: lightness scale for the base hue
      return [hslToHex(h, s, 15), hslToHex(h, s, 32), hslToHex(h, s, 50), hslToHex(h, s, 68), hslToHex(h, s, 85)];
    case 'custom': {
      const a = customAngle || 30;
      return [hex, hslToHex(addH(h, a), s, l), hslToHex(addH(h, a * 2), s, l), hslToHex(addH(h, a * 3), s, l), hslToHex(addH(h, a * 4), s, l)];
    }
    default: return [hex];
  }
}

// Tailwind-style 50–950 shade scale
const SCALE_STEPS = [
  { name: '50', l: 97 }, { name: '100', l: 93 }, { name: '200', l: 86 },
  { name: '300', l: 77 }, { name: '400', l: 66 }, { name: '500', l: 56 },
  { name: '600', l: 47 }, { name: '700', l: 39 }, { name: '800', l: 31 },
  { name: '900', l: 23 }, { name: '950', l: 15 }
];
function shadeScale(hex) {
  const { h, s } = hexToHSL(hex);
  return SCALE_STEPS.map(st => ({ name: st.name, hex: hslToHex(h, clamp(s, 0, 100), st.l) }));
}

// ── Clipboard (with focus-loss fallback for side panel) ──────────────────────
function copyText(text, onDone) {
  const fallback = () => {
    const active = document.activeElement;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch (e) { copied = false; }
    ta.remove();
    if (active && typeof active.focus === 'function') active.focus();
    if (onDone) onDone(copied);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => { if (onDone) onDone(true); }).catch(fallback);
  } else fallback();
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, 1400);
}

// ── State ─────────────────────────────────────────────────────────────────────
function normalizeState(st) {
  const validHexes = values => (Array.isArray(values) ? values : [])
    .filter(isValidHex)
    .slice(0, 30)
    .map(value => value.toLowerCase());
  const palettes = (Array.isArray(st.savedPalettes) ? st.savedPalettes : [])
    .filter(item => item && Array.isArray(item.colors) && item.colors.length > 0 && item.colors.every(isValidHex))
    .slice(0, 50)
    .map((item, index) => {
      const itemMode = VALID_MODES.has(item.mode) ? item.mode : 'analogous';
      const legacyBase = itemMode === 'analogous' || itemMode === 'monochromatic'
        ? (item.colors[1] || item.colors[0])
        : item.colors[0];
      return {
        id: String(item.id || `legacy-${index}`),
        name: String(item.name || 'Saved palette').slice(0, 80),
        mode: itemMode,
        customAngle: clamp(Number(item.customAngle) || 30, 5, 120),
        base: isValidHex(item.base) ? item.base.toLowerCase() : legacyBase.toLowerCase(),
        colors: item.colors.slice(0, 12).map(value => value.toLowerCase())
      };
    });
  return {
    hex: isValidHex(st.hex) ? st.hex.toLowerCase() : '#3498db',
    mode: VALID_MODES.has(st.mode) ? st.mode : 'analogous',
    lightness: clamp(Math.round(Number(st.lightness) || 0), 0, 100),
    customAngle: clamp(Math.round(Number(st.customAngle) || 30), 5, 120),
    cvd: VALID_CVD.has(st.cvd) ? st.cvd : 'none',
    history: validHexes(st.history),
    savedPalettes: palettes
  };
}

let currentHex = '#3498db';
let mode = 'analogous';
let lightness = 50;
let customAngle = 30;
let cvd = 'none';
let history = [];
let savedPalettes = [];
let activeTab = 'palette';
let myWindowId = null; // pre-fetched for the side-panel gesture fix

function persist() {
  stSet({ hex: currentHex, mode, lightness, customAngle, cvd, history, savedPalettes });
}

function pushHistory(hex, shouldPersist = true) {
  if (!isValidHex(hex)) return;
  hex = hex.toUpperCase();
  history = [hex].concat(history.filter(c => c !== hex)).slice(0, 30);
  if (shouldPersist) persist();
  if (activeTab === 'history') renderHistory();
}

// ── Canvas Wheel ──────────────────────────────────────────────────────────────
const canvas = document.getElementById('colorWheel');
const ctx = canvas.getContext('2d');
const wheelWrap = canvas.parentElement;
const WHEEL_CSS_SIZE = 200;
let R = WHEEL_CSS_SIZE / 2;
let lastPalette = [currentHex];
let resizeFrame = 0;

function sizeWheelCanvas() {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    const rect = wheelWrap.getBoundingClientRect();
    const cssSize = clamp(Math.floor(Math.min(rect.width || WHEEL_CSS_SIZE, WHEEL_CSS_SIZE)), 120, WHEEL_CSS_SIZE);
    const dpr = clamp(window.devicePixelRatio || 1, 1, 4);
    const pixelSize = Math.round(cssSize * dpr);
    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
      canvas.width = pixelSize;
      canvas.height = pixelSize;
    }
    canvas.style.width = cssSize + 'px';
    canvas.style.height = cssSize + 'px';
    R = cssSize / 2;
    ctx.setTransform(pixelSize / cssSize, 0, 0, pixelSize / cssSize, 0, 0);
    drawWheel(lastPalette);
    updateCursorFromHex(currentHex);
  });
}

function drawWheel(palette) {
  lastPalette = palette;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.width / (R * 2);
  ctx.scale(scale, scale);
  const size = R * 2;
  ctx.clearRect(0, 0, size, size);
  for (let a = 0; a < 360; a++) {
    ctx.beginPath();
    ctx.moveTo(R, R);
    ctx.arc(R, R, R, (a - 0.6) * Math.PI / 180, (a + 1.2) * Math.PI / 180);
    ctx.closePath();
    ctx.fillStyle = `hsl(${a},100%,50%)`;
    ctx.fill();
  }
  const grd = ctx.createRadialGradient(R, R, 0, R, R, R);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)');
  grd.addColorStop(0.7, 'rgba(255,255,255,0.2)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(R, R, R, 0, Math.PI * 2); ctx.fill();
  const grd2 = ctx.createRadialGradient(R, R, 0, R, R, R);
  grd2.addColorStop(0, 'rgba(0,0,0,0.35)');
  grd2.addColorStop(0.4, 'rgba(0,0,0,0)');
  ctx.fillStyle = grd2;
  ctx.beginPath(); ctx.arc(R, R, R, 0, Math.PI * 2); ctx.fill();

  // Draw connecting harmony lines/polygon on wheel if palette has > 1 color and not monochromatic/shades
  if (palette.length > 1 && mode !== 'monochromatic' && mode !== 'shades') {
    const points = palette.map(c => {
      const { h, s } = hexToHSL(c);
      const a = h * Math.PI / 180;
      const d = (s / 100) * R;
      return { x: R + d * Math.cos(a), y: R + d * Math.sin(a) };
    });

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let k = 1; k < points.length; k++) {
      ctx.lineTo(points[k].x, points[k].y);
    }
    if (points.length > 2) ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    if (points.length > 2) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw nodes on wheel
  const normalizedBase = (currentHex || '').toLowerCase();
  palette.forEach((c, i) => {
    const isBase = c.toLowerCase() === normalizedBase || (palette.indexOf(c) === 0 && !palette.some(col => col.toLowerCase() === normalizedBase));
    const { h, s } = hexToHSL(c);
    const a = h * Math.PI / 180;
    const d = (s / 100) * R;
    const x = R + d * Math.cos(a);
    const y = R + d * Math.sin(a);
    ctx.beginPath();
    ctx.arc(x, y, isBase ? 8 : 5.5, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.lineWidth = isBase ? 2.5 : 1.5;
    ctx.strokeStyle = isBase ? '#fff' : 'rgba(255,255,255,0.7)';
    ctx.stroke();
  });
  ctx.restore();
}

function updateCursorFromHex(hex) {
  const { h, s } = hexToHSL(hex);
  const a = h * Math.PI / 180;
  const d = (s / 100) * R;
  const cur = document.getElementById('wheelCursor');
  cur.style.display = 'block';
  cur.style.left = (R + d * Math.cos(a)) + 'px';
  cur.style.top = (R + d * Math.sin(a)) + 'px';
  cur.style.background = hex;
}

// ── Core set/render ───────────────────────────────────────────────────────────
function updateHslControls() {
  const { h, s } = hexToHSL(currentHex);
  const hueSlider = document.getElementById('hueSlider');
  const satSlider = document.getElementById('satSlider');
  hueSlider.value = Math.round(h);
  satSlider.value = Math.round(s);
  hueSlider.setAttribute('aria-valuetext', Math.round(h) + ' degrees');
  satSlider.setAttribute('aria-valuetext', Math.round(s) + ' percent');
  document.getElementById('hueValue').textContent = Math.round(h) + '°';
  document.getElementById('satValue').textContent = Math.round(s) + '%';
}

function applyColor(hex, opts) {
  opts = opts || {};
  currentHex = hex.toLowerCase();
  document.getElementById('colorPicker').value = currentHex;
  document.getElementById('hexInput').value = currentHex.slice(1).toUpperCase();

  const preview = document.getElementById('colorPreview');
  preview.style.backgroundColor = currentHex;
  const rw = contrastRatio(currentHex, '#ffffff');
  const rb = contrastRatio(currentHex, '#000000');
  preview.style.color = rw >= rb ? '#ffffff' : '#000000';
  const name = ColorCore.nearestColorName(currentHex);
  preview.setAttribute('aria-label', `Pick from screen. Current color ${currentHex.toUpperCase()}, nearest CSS name ${name.name}`);
  document.getElementById('colorName').textContent = name.exact
    ? `CSS name: ${name.name}`
    : `Nearest CSS name: ${name.name} (${name.hex.toUpperCase()})`;

  if (!opts.keepLightness) {
    lightness = Math.round(hexToHSL(currentHex).l);
    document.getElementById('lightSlider').value = lightness;
    document.getElementById('lightSlider').setAttribute('aria-valuetext', lightness + ' percent');
    document.getElementById('lightVal').textContent = lightness + '%';
  }
  if (!opts.skipCursor) updateCursorFromHex(currentHex);
  updateHslControls();
  render();
}

function setColor(hex, opts) {
  opts = opts || {};
  if (!isValidHex(hex)) return;
  applyColor(hex, opts);
  if (opts.addToHistory) pushHistory(currentHex, false);
  if (opts.persist !== false) persist();
}

function render() {
  const pal = harmonies(currentHex, mode, customAngle);
  drawWheel(pal);
  renderPalette(pal);
  renderFormats();
  if (activeTab === 'scale') renderScale();
}

// ── Format bar ────────────────────────────────────────────────────────────────
function formatStrings(hex) {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = hexToHSL(hex);
  const cm = rgbToCmyk(r, g, b);
  const name = ColorCore.nearestColorName(hex);
  return [
    { label: 'HEX', value: hex.toUpperCase() },
    { label: 'RGB', value: `rgb(${r}, ${g}, ${b})` },
    { label: 'HSL', value: `hsl(${h}, ${s}%, ${l}%)` },
    { label: 'OKLCH', value: ColorCore.formatOklch(hex) },
    { label: 'P3', value: ColorCore.formatDisplayP3(hex) },
    { label: 'CMYK', value: `cmyk(${cm.c}%, ${cm.m}%, ${cm.y}%, ${cm.k}%)` },
    { label: 'NAME', value: name.exact ? name.name : `~${name.name}` }
  ];
}
function renderFormats() {
  const wrap = document.getElementById('formats');
  wrap.replaceChildren();
  formatStrings(currentHex).forEach(f => {
    const chip = document.createElement('button');
    chip.className = 'fmt-chip';
    chip.title = `Copy ${f.label}: ${f.value}`;
    chip.setAttribute('aria-label', `Copy ${f.label} value ${f.value}`);
    const label = document.createElement('span');
    label.className = 'fmt-label';
    label.textContent = f.label;
    const value = document.createElement('span');
    value.className = 'fmt-value';
    value.textContent = f.value;
    chip.append(label, value);
    chip.addEventListener('click', () => copyText(f.value, success => toast(success ? f.label + ' copied' : 'Copy failed')));
    wrap.appendChild(chip);
  });
}

// ── Palette rendering with WCAG badges + CVD preview ─────────────────────────
function wcagBadge(hex) {
  const rw = contrastRatio(hex, '#ffffff');
  const rb = contrastRatio(hex, '#000000');
  const best = rw >= rb ? { on: 'white', r: rw } : { on: 'black', r: rb };
  let grade = 'FAIL';
  if (best.r >= 7) grade = 'AAA';
  else if (best.r >= 4.5) grade = 'AA';
  else if (best.r >= 3) grade = 'AA18';
  return { grade, ratio: best.r.toFixed(1), on: best.on };
}

function bestTextColor(hex) {
  return contrastRatio(hex, '#ffffff') >= contrastRatio(hex, '#000000') ? '#ffffff' : '#000000';
}

function renderPalette(colors) {
  const p = document.getElementById('palette');
  p.replaceChildren();
  colors.forEach(c => {
    const display = cvd === 'none' ? c : simulateCvd(c, cvd);
    const textColor = bestTextColor(display);
    const badge = wcagBadge(c);
    const name = ColorCore.nearestColorName(c);
    const sw = document.createElement('div');
    sw.className = 'swatch';
    sw.style.backgroundColor = display;
    sw.title = `${c.toUpperCase()} — nearest CSS name ${name.name}; ${badge.ratio}:1 on ${badge.on} (${badge.grade === 'AA18' ? 'AA large text' : badge.grade}).`;

    const badgeEl = document.createElement('span');
    badgeEl.className = 'wcag-badge' + (badge.grade === 'FAIL' ? ' fail' : '');
    badgeEl.style.color = textColor;
    badgeEl.textContent = badge.grade === 'AA18' ? 'AA L' : badge.grade;

    const copy = document.createElement('button');
    copy.className = 'swatch-main';
    copy.type = 'button';
    copy.setAttribute('aria-label', `Copy ${c.toUpperCase()}, nearest CSS name ${name.name}, contrast ${badge.ratio} to 1 on ${badge.on}`);
    copy.title = `Copy ${c.toUpperCase()}`;

    const copyIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    copyIcon.setAttribute('class', 'swatch-copy-icon');
    copyIcon.setAttribute('width', '11');
    copyIcon.setAttribute('height', '11');
    copyIcon.setAttribute('viewBox', '0 0 24 24');
    copyIcon.setAttribute('fill', 'none');
    copyIcon.setAttribute('stroke', textColor);
    copyIcon.setAttribute('stroke-width', '2.5');
    copyIcon.setAttribute('aria-hidden', 'true');
    copyIcon.innerHTML = '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>';

    const hex = document.createElement('span');
    hex.className = 'swatch-hex';
    hex.style.color = textColor;
    hex.textContent = c.toUpperCase();
    copy.append(copyIcon, hex);
    copy.addEventListener('click', () => copyText(c.toUpperCase(), success => {
      if (!success) return toast('Copy failed');
      sw.classList.add('copied');
      hex.style.opacity = '0';
      setTimeout(() => {
        sw.classList.remove('copied');
        hex.style.opacity = '1';
      }, 900);
    }));

    const use = document.createElement('button');
    use.className = 'swatch-use';
    use.type = 'button';
    use.textContent = 'Use';
    use.style.color = textColor;
    use.setAttribute('aria-label', `Set ${c.toUpperCase()} as base color`);
    use.addEventListener('click', () => setColor(c, { addToHistory: true }));
    sw.append(badgeEl, copy, use);
    p.appendChild(sw);
  });
}

// ── Scale tab ─────────────────────────────────────────────────────────────────
function renderScale() {
  const grid = document.getElementById('scaleGrid');
  grid.replaceChildren();
  shadeScale(currentHex).forEach(st => {
    const row = document.createElement('button');
    row.className = 'scale-cell';
    row.style.backgroundColor = st.hex;
    row.style.color = bestTextColor(st.hex);
    row.title = `Copy ${st.hex.toUpperCase()}`;
    const step = document.createElement('span');
    step.textContent = st.name;
    const hex = document.createElement('span');
    hex.className = 'scale-hex';
    hex.textContent = st.hex.toUpperCase();
    row.append(step, hex);
    row.addEventListener('click', () => copyText(st.hex.toUpperCase(), success => toast(success ? st.hex.toUpperCase() + ' copied' : 'Copy failed')));
    grid.appendChild(row);
  });
}

// ── History tab ───────────────────────────────────────────────────────────────
function renderHistory() {
  const grid = document.getElementById('historyGrid');
  const empty = document.getElementById('historyEmpty');
  grid.replaceChildren();
  empty.hidden = history.length > 0;
  history.forEach(c => {
    const cell = document.createElement('div');
    cell.className = 'hist-cell';
    cell.style.backgroundColor = c;
    cell.title = `${c.toUpperCase()} — nearest CSS name ${ColorCore.nearestColorName(c).name}`;
    const use = document.createElement('button');
    use.className = 'hist-use';
    use.type = 'button';
    use.textContent = 'Use';
    use.setAttribute('aria-label', `Use ${c.toUpperCase()} as base color`);
    use.addEventListener('click', () => { setColor(c, { addToHistory: false }); switchTab('palette'); });
    const copy = document.createElement('button');
    copy.className = 'hist-copy';
    copy.type = 'button';
    copy.textContent = 'Copy';
    copy.setAttribute('aria-label', `Copy ${c.toUpperCase()}`);
    copy.addEventListener('click', () => copyText(c, success => toast(success ? c + ' copied' : 'Copy failed')));
    cell.append(use, copy);
    grid.appendChild(cell);
  });
}

// ── Saved palettes tab ────────────────────────────────────────────────────────
function renderSaved() {
  const list = document.getElementById('savedList');
  const empty = document.getElementById('savedEmpty');
  list.replaceChildren();
  empty.hidden = savedPalettes.length > 0;
  savedPalettes.forEach(p => {
    const item = document.createElement('article');
    item.className = 'saved-item';
    const strip = document.createElement('div');
    strip.className = 'saved-strip';
    strip.setAttribute('aria-hidden', 'true');
    p.colors.forEach(c => {
      const chip = document.createElement('span');
      chip.className = 'saved-chip';
      chip.style.background = c;
      strip.appendChild(chip);
    });
    const meta = document.createElement('div');
    meta.className = 'saved-meta';
    const name = document.createElement('span');
    name.className = 'saved-name';
    name.textContent = p.name;
    name.title = p.name;
    const actions = document.createElement('span');
    actions.className = 'saved-actions';
    [['Load', 'load'], ['Copy', 'copy'], ['Delete', 'del']].forEach(([text, action]) => {
      const button = document.createElement('button');
      button.className = 'mini-btn' + (action === 'del' ? ' danger' : '');
      button.type = 'button';
      button.dataset.act = action;
      button.textContent = text;
      button.setAttribute('aria-label', `${text} palette ${p.name}`);
      actions.appendChild(button);
    });
    meta.append(name, actions);
    item.append(strip, meta);
    item.querySelector('[data-act="load"]').addEventListener('click', () => {
      mode = p.mode;
      customAngle = p.customAngle;
      document.getElementById('customAngle').value = customAngle;
      document.getElementById('customAngleVal').textContent = customAngle + '°';
      document.getElementById('customAngle').setAttribute('aria-valuetext', customAngle + ' degrees');
      syncModeButtons();
      setColor(p.base, { addToHistory: false });
      switchTab('palette');
      toast('Palette loaded');
    });
    item.querySelector('[data-act="copy"]').addEventListener('click', () => {
      copyText(p.colors.map(c => c.toUpperCase()).join(', '), success => toast(success ? 'Palette copied' : 'Copy failed'));
    });
    item.querySelector('[data-act="del"]').addEventListener('click', () => {
      savedPalettes = savedPalettes.filter(x => x.id !== p.id);
      persist();
      renderSaved();
    });
    list.appendChild(item);
  });
}

// ── Exports ───────────────────────────────────────────────────────────────────
function exportPalette(fmt) {
  const pal = harmonies(currentHex, mode, customAngle).map(c => c.toLowerCase());
  let out = '';
  if (fmt === 'css') {
    out = ':root {\n' + pal.map((c, i) => `  --color-${i + 1}: ${c};`).join('\n') + '\n}';
  } else if (fmt === 'modern') {
    out = ':root {\n' + pal.map((c, i) => `  --color-${i + 1}: ${c};`).join('\n') + '\n}\n'
      + '@supports (color: oklch(50% 0 0)) {\n  :root {\n'
      + pal.map((c, i) => `    --color-${i + 1}: ${ColorCore.formatOklch(c)};\n    --color-${i + 1}-p3: ${ColorCore.formatDisplayP3(c)};`).join('\n')
      + '\n  }\n}';
  } else if (fmt === 'scss') {
    out = pal.map((c, i) => `$color-${i + 1}: ${c};`).join('\n');
  } else if (fmt === 'tailwind') {
    out = '@theme {\n' + pal.map((c, i) => `  --color-brand-${(i + 1) * 100}: ${c};`).join('\n') + '\n}';
  } else if (fmt === 'json') {
    const obj = {
      name: mode + ' palette',
      base: { hex: currentHex, name: ColorCore.nearestColorName(currentHex).name },
      colors: {}
    };
    pal.forEach((c, i) => {
      obj.colors['color-' + (i + 1)] = {
        value: c,
        type: 'color',
        name: ColorCore.nearestColorName(c).name,
        oklch: ColorCore.formatOklch(c),
        displayP3: ColorCore.formatDisplayP3(c)
      };
    });
    out = JSON.stringify(obj, null, 2);
  }
  copyText(out, success => toast(success ? fmt.toUpperCase() + ' export copied' : 'Copy failed'));
}

// ── Tabs ─────────────────────────────────────────────────────────────────────
function switchTab(tab, focusPanel) {
  if (!['palette', 'scale', 'history', 'saved'].includes(tab)) return;
  activeTab = tab;
  document.querySelectorAll('.tab').forEach(b => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
  });
  ['palette', 'scale', 'history', 'saved'].forEach(t => {
    document.getElementById('tab-' + t).hidden = t !== tab;
  });
  if (focusPanel) document.getElementById('tab-' + tab).focus();
  if (tab === 'scale') renderScale();
  if (tab === 'history') renderHistory();
  if (tab === 'saved') renderSaved();
}

function syncModeButtons() {
  document.querySelectorAll('.h-btn').forEach(b => {
    const active = b.dataset.mode === mode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  document.getElementById('customRow').hidden = mode !== 'custom';
}

// ── Page Color Analyzer (ColorZilla-style) ───────────────────────────────────
// Injected into the page: walks computed styles and ranks colors by usage.
function pageColorCollector() {
  const counts = {};
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const toHex = value => {
    if (!value || value === 'transparent') return null;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = '#000000';
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    if (a < 255) return null;
    const c = channel => channel.toString(16).padStart(2, '0');
    return '#' + c(r) + c(g) + c(b);
  };
  const els = document.querySelectorAll('body, body *');
  const max = Math.min(els.length, 4000);
  for (let i = 0; i < max; i++) {
    const cs = getComputedStyle(els[i]);
    [cs.color, cs.backgroundColor, cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor].forEach(value => {
      const hex = toHex(value);
      if (hex) counts[hex] = (counts[hex] || 0) + 1;
    });
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 24);
}

function isAnalyzerTab(tab) {
  return tab && typeof tab.id === 'number' && /^https?:|^file:/.test(tab.url || '');
}

function queryAnalyzerTabs(callback) {
  const hasSourceWindow = Number.isInteger(PANEL_SOURCE_WINDOW_ID) && PANEL_SOURCE_WINDOW_ID > 0;
  const query = hasSourceWindow
    ? { active: true, windowId: PANEL_SOURCE_WINDOW_ID }
    : { active: true, lastFocusedWindow: true };
  chrome.tabs.query(query, tabs => {
    if (!chrome.runtime.lastError && tabs.some(isAnalyzerTab)) {
      callback(tabs.filter(isAnalyzerTab));
      return;
    }
    if (hasSourceWindow) { callback([]); return; }
    // Side-panel and popup contexts can fall back to active tabs across browser
    // windows if a focused extension window itself has no web tab.
    chrome.tabs.query({ active: true }, allTabs => {
      if (chrome.runtime.lastError) { callback([]); return; }
      callback(allTabs.filter(isAnalyzerTab));
    });
  });
}

function originPattern(url) {
  try { return url + '/*'; } catch (e) { return null; }
}

function ensureAnalyzerAccess(tab, callback) {
  if (!chrome.permissions || !tab.url || !/^https?:/.test(tab.url)) {
    callback(!/^https?:/.test(tab.url || ''));
    return;
  }
  const origin = new URL(tab.url).origin;
  chrome.permissions.contains({ origins: [originPattern(origin)] }, granted => {
    if (granted) { callback(true); return; }
    chrome.permissions.request({ origins: [originPattern(origin)] }, callback);
  });
}

function runAnalyzer() {
  if (!IS_EXT || !chrome.scripting) { toast('Available in Chrome only'); return; }
  queryAnalyzerTabs(tabs => {
    const tab = tabs[0];
    if (!tab) { toast('Cannot analyze this page'); return; }
    ensureAnalyzerAccess(tab, granted => {
      if (!granted) { toast('Page access was not granted'); return; }
      chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageColorCollector }, results => {
        if (chrome.runtime.lastError || !results || !results[0]) { toast('Analyze failed'); return; }
        showAnalyzerResults(Array.isArray(results[0].result) ? results[0].result : []);
      });
    });
  });
}

let analyzerReturnFocus = null;

function showAnalyzerResults(entries) {
  const overlay = document.getElementById('analyzerOverlay');
  const wrap = document.getElementById('analyzerResults');
  wrap.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = 'No opaque colors found.';
    wrap.appendChild(empty);
  }
  entries.forEach(entry => {
    const [rawHex, rawCount] = entry;
    if (!isValidHex(rawHex)) return;
    const hex = rawHex.toLowerCase();
    const count = Number(rawCount) || 0;
    const cell = document.createElement('button');
    cell.className = 'analyzer-cell';
    cell.style.backgroundColor = hex;
    cell.style.color = bestTextColor(hex);
    cell.title = `${hex.toUpperCase()} — used ${count} times. Activate to set as base.`;
    cell.setAttribute('aria-label', `Set ${hex.toUpperCase()}, used ${count} times, as base color`);
    const value = document.createElement('span');
    value.textContent = hex.toUpperCase();
    const frequency = document.createElement('span');
    frequency.className = 'analyzer-count';
    frequency.textContent = count + '×';
    cell.append(value, frequency);
    cell.addEventListener('click', () => {
      setColor(hex, { addToHistory: true });
      closeAnalyzer();
    });
    wrap.appendChild(cell);
  });
  analyzerReturnFocus = document.activeElement;
  overlay.hidden = false;
  requestAnimationFrame(() => document.getElementById('analyzerClose').focus());
}

function closeAnalyzer() {
  const overlay = document.getElementById('analyzerOverlay');
  overlay.hidden = true;
  if (analyzerReturnFocus && typeof analyzerReturnFocus.focus === 'function') analyzerReturnFocus.focus();
  analyzerReturnFocus = null;
}

// ── Event Listeners ──────────────────────────────────────────────────────────
document.getElementById('colorPicker').addEventListener('input', e => setColor(e.target.value));
document.getElementById('colorPicker').addEventListener('change', e => pushHistory(e.target.value));

const hexInput = document.getElementById('hexInput');
hexInput.addEventListener('input', e => {
  const raw = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
  e.target.value = raw;
  if (raw.length === 6) setColor('#' + raw, { addToHistory: true });
});
hexInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && hexInput.value.length === 6) setColor('#' + hexInput.value, { addToHistory: true });
});

// Unified Pointer Events cover mouse, pen, and touch with capture-based dragging.
let activeWheelPointer = null;
function updateWheelFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left - rect.width / 2;
  const y = e.clientY - rect.top - rect.height / 2;
  const dist = Math.hypot(x, y);
  if (dist > rect.width / 2) return false;
  let h = Math.atan2(y, x) * 180 / Math.PI;
  if (h < 0) h += 360;
  const s = clamp((dist / (rect.width / 2)) * 100, 0, 100);
  const hex = hslToHex(h, s, lightness);
  setColor(hex, { skipCursor: true, keepLightness: true, persist: false });
  const cur = document.getElementById('wheelCursor');
  cur.style.display = 'block';
  cur.style.left = (x + rect.width / 2) + 'px';
  cur.style.top = (y + rect.height / 2) + 'px';
  cur.style.background = hex;
  return true;
}
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !updateWheelFromEvent(e)) return;
  activeWheelPointer = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  e.preventDefault();
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== activeWheelPointer) return;
  updateWheelFromEvent(e);
  e.preventDefault();
});
function finishWheelPointer(e) {
  if (e.pointerId !== activeWheelPointer) return;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  activeWheelPointer = null;
  pushHistory(currentHex);
}
canvas.addEventListener('pointerup', finishWheelPointer);
canvas.addEventListener('pointercancel', finishWheelPointer);

const hueSlider = document.getElementById('hueSlider');
const satSlider = document.getElementById('satSlider');
function setHslFromControls() {
  const h = +hueSlider.value;
  const s = +satSlider.value;
  setColor(hslToHex(h, s, lightness), { keepLightness: true, persist: false });
}
hueSlider.addEventListener('input', setHslFromControls);
satSlider.addEventListener('input', setHslFromControls);
hueSlider.addEventListener('change', () => pushHistory(currentHex));
satSlider.addEventListener('change', () => pushHistory(currentHex));

// Lightness slider
const lightSlider = document.getElementById('lightSlider');
lightSlider.addEventListener('input', e => {
  lightness = +e.target.value;
  document.getElementById('lightVal').textContent = lightness + '%';
  const { h, s } = hexToHSL(currentHex);
  setColor(hslToHex(h, s, lightness), { keepLightness: true });
});
lightSlider.addEventListener('change', () => pushHistory(currentHex));

// Randomize (button + spacebar)
function randomize() {
  const h = Math.floor(Math.random() * 360);
  const s = 55 + Math.floor(Math.random() * 40);
  const l = 40 + Math.floor(Math.random() * 30);
  setColor(hslToHex(h, s, l), { addToHistory: true });
}
document.getElementById('randomBtn').addEventListener('click', randomize);
document.addEventListener('keydown', e => {
  if (e.code === 'Space' && !/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(document.activeElement.tagName)) {
    e.preventDefault(); randomize();
  }
});

// Harmony buttons
document.getElementById('harmonyGrid').addEventListener('click', e => {
  const btn = e.target.closest('.h-btn');
  if (!btn) return;
  mode = btn.dataset.mode;
  syncModeButtons();
  render();
  persist();
});

// Custom angle
document.getElementById('customAngle').addEventListener('input', e => {
  customAngle = +e.target.value;
  document.getElementById('customAngleVal').textContent = customAngle + '°';
  document.getElementById('customAngle').setAttribute('aria-valuetext', customAngle + ' degrees');
  render();
  persist();
});

// Tabs: automatic activation with APG keyboard navigation.
const tabs = document.getElementById('tabs');
tabs.addEventListener('click', e => {
  const btn = e.target.closest('.tab');
  if (btn) switchTab(btn.dataset.tab);
});
tabs.addEventListener('keydown', e => {
  const buttons = Array.from(tabs.querySelectorAll('.tab'));
  const index = buttons.indexOf(document.activeElement);
  if (index < 0) return;
  let next = index;
  if (e.key === 'ArrowRight') next = (index + 1) % buttons.length;
  else if (e.key === 'ArrowLeft') next = (index - 1 + buttons.length) % buttons.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = buttons.length - 1;
  else return;
  e.preventDefault();
  switchTab(buttons[next].dataset.tab);
  buttons[next].focus();
});

// CVD preview
document.getElementById('cvdSelect').addEventListener('change', e => {
  cvd = e.target.value;
  render();
  persist();
});

// Copy all
document.getElementById('copyAllBtn').addEventListener('click', () => {
  const pal = harmonies(currentHex, mode, customAngle);
  copyText(pal.map(c => c.toUpperCase()).join(', '), success => {
    if (!success) { toast('Copy failed'); return; }
    const btn = document.getElementById('copyAllBtn');
    btn.classList.add('success');
    btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Copied!`;
    setTimeout(() => {
      btn.classList.remove('success');
      btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy All`;
    }, 2000);
  });
});

// Copy scale
document.getElementById('copyScaleBtn').addEventListener('click', () => {
  copyText(shadeScale(currentHex).map(s => `${s.name}: ${s.hex.toUpperCase()}`).join('\n'), success => toast(success ? 'Scale copied' : 'Copy failed'));
});

// Save palette
document.getElementById('saveBtn').addEventListener('click', () => {
  const pal = harmonies(currentHex, mode, customAngle);
  const name = mode.charAt(0).toUpperCase() + mode.slice(1) + ' ' + currentHex.toUpperCase();
  const id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  savedPalettes = [{ id, name, mode, customAngle, base: currentHex, colors: pal }]
    .concat(savedPalettes).slice(0, 50);
  persist();
  toast('Palette saved');
});

// Export menu
const exportBtn = document.getElementById('exportBtn');
const exportMenu = document.getElementById('exportMenu');
const exportItems = Array.from(exportMenu.querySelectorAll('[data-fmt]'));
function setExportMenu(open, returnFocus) {
  exportMenu.hidden = !open;
  exportBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (returnFocus && !open) exportBtn.focus();
}
function focusExportItem(index) {
  const next = (index + exportItems.length) % exportItems.length;
  exportItems[next].focus();
}
exportBtn.addEventListener('click', e => {
  e.stopPropagation();
  const open = exportMenu.hidden;
  setExportMenu(open, false);
  if (open) focusExportItem(0);
});
exportBtn.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    setExportMenu(true, false);
    focusExportItem(e.key === 'ArrowUp' ? exportItems.length - 1 : 0);
  }
});
exportMenu.addEventListener('click', e => {
  const b = e.target.closest('[data-fmt]');
  if (b) { exportPalette(b.dataset.fmt); setExportMenu(false, true); }
});
exportMenu.addEventListener('keydown', e => {
  const index = exportItems.indexOf(document.activeElement);
  if (index < 0) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); focusExportItem(index + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); focusExportItem(index - 1); }
  else if (e.key === 'Home') { e.preventDefault(); focusExportItem(0); }
  else if (e.key === 'End') { e.preventDefault(); focusExportItem(exportItems.length - 1); }
  else if (e.key === 'Escape') { e.preventDefault(); setExportMenu(false, true); }
  else if (e.key === 'Tab') setExportMenu(false, false);
});
document.addEventListener('click', () => setExportMenu(false, false));

// Clear history
document.getElementById('clearHistoryBtn').addEventListener('click', () => {
  history = [];
  persist();
  renderHistory();
});

// Analyzer
const analyzerOverlay = document.getElementById('analyzerOverlay');
document.getElementById('analyzeBtn').addEventListener('click', runAnalyzer);
document.getElementById('analyzerClose').addEventListener('click', closeAnalyzer);
analyzerOverlay.addEventListener('click', e => { if (e.target === analyzerOverlay) closeAnalyzer(); });
analyzerOverlay.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); closeAnalyzer(); return; }
  if (e.key !== 'Tab') return;
  const focusable = Array.from(analyzerOverlay.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'));
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

// Float / Side panel (popup only)
const floatBtn = document.getElementById('floatBtn');
floatBtn.addEventListener('click', () => {
  if (!IS_EXT) { toast('Available in Chrome only'); return; }
  chrome.runtime.sendMessage({ action: 'openFloat', sourceWindowId: myWindowId }, response => {
    const error = chrome.runtime.lastError;
    if (error || !response || !response.ok) { toast('Could not open floating window'); return; }
    window.close();
  });
});
const spBtn = document.getElementById('openSidePanel');
spBtn.addEventListener('click', () => {
  if (!IS_EXT) { toast('Available in Chrome only'); return; }
  chrome.runtime.sendMessage({ action: 'openSidePanel', windowId: myWindowId }, response => {
    const error = chrome.runtime.lastError;
    if (error || !response || !response.ok) { toast('Could not open side panel'); return; }
    window.close();
  });
});

// EyeDropper
document.getElementById('colorPreview').addEventListener('click', async () => {
  if (!window.EyeDropper) { toast('EyeDropper not supported'); return; }
  try {
    const result = await new EyeDropper().open();
    stSet({ hex: result.sRGBHex.toLowerCase() });
    setColor(result.sRGBHex, { addToHistory: true });
  } catch (e) { /* canceled */ }
});

// ── Init ─────────────────────────────────────────────────────────────────────
if (CONTEXT !== 'popup') {
  document.querySelectorAll('.popup-only').forEach(el => { el.style.display = 'none'; });
}
if (IS_EXT && chrome.windows && CONTEXT === 'popup') {
  chrome.windows.getCurrent(w => { myWindowId = w ? w.id : null; });
}

function applyStoredState(st) {
  const state = normalizeState(st);
  mode = state.mode;
  lightness = state.lightness;
  customAngle = state.customAngle;
  cvd = state.cvd;
  history = state.history;
  savedPalettes = state.savedPalettes;
  document.getElementById('customAngle').value = customAngle;
  document.getElementById('customAngleVal').textContent = customAngle + '°';
  document.getElementById('customAngle').setAttribute('aria-valuetext', customAngle + ' degrees');
  document.getElementById('cvdSelect').value = cvd;
  document.getElementById('lightSlider').value = lightness;
  document.getElementById('lightSlider').setAttribute('aria-valuetext', lightness + ' percent');
  document.getElementById('lightVal').textContent = lightness + '%';
  syncModeButtons();
  applyColor(state.hex, { keepLightness: true });
  if (activeTab === 'history') renderHistory();
  if (activeTab === 'saved') renderSaved();
}

const DEFAULT_STATE = {
  hex: '#3498db', mode: 'analogous', lightness: 50, customAngle: 30,
  cvd: 'none', history: [], savedPalettes: []
};
stGet(DEFAULT_STATE, st => {
  applyStoredState(st);
  sizeWheelCanvas();
  if (window.ResizeObserver) new ResizeObserver(sizeWheelCanvas).observe(wheelWrap);
  else window.addEventListener('resize', sizeWheelCanvas);
  window.addEventListener('resize', sizeWheelCanvas);
});

if (IS_EXT && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    const next = {
      hex: changes.hex ? changes.hex.newValue : currentHex,
      mode: changes.mode ? changes.mode.newValue : mode,
      lightness: changes.lightness ? changes.lightness.newValue : lightness,
      customAngle: changes.customAngle ? changes.customAngle.newValue : customAngle,
      cvd: changes.cvd ? changes.cvd.newValue : cvd,
      history: changes.history ? changes.history.newValue : history,
      savedPalettes: changes.savedPalettes ? changes.savedPalettes.newValue : savedPalettes
    };
    applyStoredState(next);
  });
} else {
  window.addEventListener('storage', e => {
    if (!e.key || !e.key.startsWith('cw_')) return;
    const key = e.key.slice(3);
    if (!(key in DEFAULT_STATE)) return;
    stGet(DEFAULT_STATE, applyStoredState);
  });
}
