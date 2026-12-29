import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const THEMES = [
  {
    id: 'amphora',
    price: 0,
    adsRequired: 0,
    skyTop: '#244b48',
    skyMid: '#17383b',
    skyBottom: '#0a1f26',
    sunColor: '#ffd98e',
    holoColor: '#66f2ff',
    holoRim: '#d8fbff',
    glazeBase: '#1b4785',
    glazeDark: '#0f2554',
    glazeAccent: '#1e9aa8',
    glazeWarm: '#b83c32',
    goldColor: '#f0c451',
    clayColor: '#b97b56',
    stoneBase: '#9c9278',
    stoneDark: '#5b5342',
    mossColor: '#4e7c3e',
    swatch: 'linear-gradient(135deg, #1b4785 0%, #66f2ff 50%, #f0c451 100%)',
  },
  {
    id: 'kintsugi',
    price: 30,
    adsRequired: 1,
    skyTop: '#2c2238',
    skyMid: '#191326',
    skyBottom: '#0b0812',
    sunColor: '#ffcb77',
    holoColor: '#ffbe55',
    holoRim: '#fff2cc',
    glazeBase: '#1c1b24',
    glazeDark: '#0b0a0f',
    glazeAccent: '#3d334c',
    glazeWarm: '#8c3f2b',
    goldColor: '#ffd25a',
    clayColor: '#7a5240',
    stoneBase: '#6d6664',
    stoneDark: '#363132',
    mossColor: '#3f5f3c',
    swatch: 'linear-gradient(135deg, #111018 0%, #8c3f2b 50%, #ffd25a 100%)',
  },
  {
    id: 'ming',
    price: 50,
    adsRequired: 2,
    skyTop: '#2c587c',
    skyMid: '#183654',
    skyBottom: '#0c1c30',
    sunColor: '#e4f2ff',
    holoColor: '#7ee6ff',
    holoRim: '#f0fcff',
    glazeBase: '#edf4fc',
    glazeDark: '#c9dcf0',
    glazeAccent: '#1c4da1',
    glazeWarm: '#143375',
    goldColor: '#e8bd55',
    clayColor: '#d1c2b2',
    stoneBase: '#9ba6b0',
    stoneDark: '#505b66',
    mossColor: '#487654',
    swatch: 'linear-gradient(135deg, #eef4fc 0%, #1c4da1 55%, #e8bd55 100%)',
  },
  {
    id: 'jade',
    price: 60,
    adsRequired: 2,
    skyTop: '#1f4e43',
    skyMid: '#11332d',
    skyBottom: '#081b1a',
    sunColor: '#c9ffdd',
    holoColor: '#69f5c2',
    holoRim: '#e0fff3',
    glazeBase: '#2d8a6e',
    glazeDark: '#164d3e',
    glazeAccent: '#6bd1a7',
    glazeWarm: '#8c6832',
    goldColor: '#e7bd60',
    clayColor: '#a68265',
    stoneBase: '#879184',
    stoneDark: '#424a42',
    mossColor: '#569444',
    swatch: 'linear-gradient(135deg, #164d3e 0%, #6bd1a7 55%, #e7bd60 100%)',
  },
  {
    id: 'marble',
    price: 100,
    adsRequired: 3,
    skyTop: '#4c4654',
    skyMid: '#2a2633',
    skyBottom: '#14111c',
    sunColor: '#ffe4cf',
    holoColor: '#ffccf0',
    holoRim: '#fff5fb',
    glazeBase: '#ede6de',
    glazeDark: '#b8aba0',
    glazeAccent: '#8e6c88',
    glazeWarm: '#b8766c',
    goldColor: '#f2c166',
    clayColor: '#c9ae9d',
    stoneBase: '#b8afa4',
    stoneDark: '#696159',
    mossColor: '#5a7846',
    swatch: 'linear-gradient(135deg, #ede6de 0%, #b8766c 55%, #f2c166 100%)',
  },
  {
    id: 'volcano',
    price: 120,
    adsRequired: 3,
    skyTop: '#47211d',
    skyMid: '#291216',
    skyBottom: '#11080c',
    sunColor: '#ffaa5e',
    holoColor: '#ff8a4c',
    holoRim: '#ffe5c9',
    glazeBase: '#331c1f',
    glazeDark: '#170a0d',
    glazeAccent: '#c43e1c',
    glazeWarm: '#f06e1e',
    goldColor: '#ffcb47',
    clayColor: '#693c32',
    stoneBase: '#5e504e',
    stoneDark: '#2b2221',
    mossColor: '#5e6b35',
    swatch: 'linear-gradient(135deg, #170a0d 0%, #c43e1c 55%, #ffcb47 100%)',
  },
];

export function getThemeById(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

// Evaluate smooth vessel radius(v) for v in [0, 1]
function evalSpline(keys, v) {
  const t = Math.max(0, Math.min(1, v));
  for (let i = 0; i < keys.length - 1; i++) {
    const [v0, r0] = keys[i];
    const [v1, r1] = keys[i + 1];
    if (t >= v0 && t <= v1) {
      const u = (t - v0) / Math.max(1e-6, v1 - v0);
      // Smooth Hermite blend
      const s = u * u * (3 - 2 * u);
      return r0 + (r1 - r0) * s;
    }
  }
  return keys[keys.length - 1][1];
}

export const VESSEL_ARCHETYPES = [
  {
    key: 'ancient_amphora',
    height: 3.15,
    hasHandles: true,
    handleType: 'amphora',
    keys: [
      [0.0, 0.56],
      [0.06, 0.44],
      [0.14, 0.40],
      [0.24, 0.62],
      [0.42, 0.90],
      [0.58, 0.96],
      [0.70, 0.80],
      [0.79, 0.44],
      [0.91, 0.40],
      [0.97, 0.56],
      [1.0, 0.58],
    ],
  },
  {
    key: 'royal_ewer',
    height: 3.25,
    hasHandles: true,
    handleType: 'ewer',
    keys: [
      [0.0, 0.52],
      [0.08, 0.36],
      [0.20, 0.58],
      [0.36, 0.86],
      [0.54, 0.82],
      [0.68, 0.48],
      [0.84, 0.32],
      [0.96, 0.44],
      [1.0, 0.48],
    ],
  },
  {
    key: 'ming_vase',
    height: 3.3,
    hasHandles: false,
    keys: [
      [0.0, 0.48],
      [0.12, 0.56],
      [0.32, 0.68],
      [0.56, 0.96],
      [0.70, 0.88],
      [0.80, 0.42],
      [0.94, 0.40],
      [1.0, 0.50],
    ],
  },
  {
    key: 'temple_chalice',
    height: 3.05,
    hasHandles: false,
    keys: [
      [0.0, 0.64],
      [0.08, 0.42],
      [0.24, 0.24],
      [0.40, 0.32],
      [0.54, 0.72],
      [0.76, 0.88],
      [0.95, 0.96],
      [1.0, 0.98],
    ],
  },
  {
    key: 'kintsugi_bowl',
    height: 2.35,
    hasHandles: false,
    keys: [
      [0.0, 0.48],
      [0.08, 0.44],
      [0.22, 0.76],
      [0.46, 1.08],
      [0.76, 1.15],
      [0.94, 1.10],
      [1.0, 1.08],
    ],
  },
  {
    key: 'imperial_urn',
    height: 3.0,
    hasHandles: true,
    handleType: 'urn',
    keys: [
      [0.0, 0.58],
      [0.10, 0.62],
      [0.30, 0.88],
      [0.56, 1.06],
      [0.74, 0.92],
      [0.84, 0.54],
      [0.95, 0.58],
      [1.0, 0.64],
    ],
  },
  {
    key: 'celestial_lantern',
    height: 3.2,
    hasHandles: false,
    keys: [
      [0.0, 0.50],
      [0.12, 0.76],
      [0.28, 0.88],
      [0.46, 0.74],
      [0.62, 0.94],
      [0.78, 0.76],
      [0.90, 0.42],
      [1.0, 0.48],
    ],
  },
  {
    key: 'golden_gourd',
    height: 3.35,
    hasHandles: false,
    keys: [
      [0.0, 0.52],
      [0.14, 0.86],
      [0.32, 0.96],
      [0.48, 0.68],
      [0.56, 0.40],
      [0.68, 0.66],
      [0.80, 0.68],
      [0.92, 0.36],
      [1.0, 0.42],
    ],
  },
];

export function sampleProfile(archetype, v) {
  const vc = Math.max(0, Math.min(1, v));
  const r = evalSpline(archetype.keys, vc);
  const y = (vc - 0.5) * archetype.height;
  return { r, y };
}

export function surfacePoint(archetype, theta, v, rOffset = 0) {
  const { r, y } = sampleProfile(archetype, v);
  const rad = Math.max(0.06, r + rOffset);
  return new THREE.Vector3(Math.cos(theta) * rad, y, Math.sin(theta) * rad);
}

export function surfaceNormal(archetype, theta, v) {
  const eps = 0.008;
  const p0 = sampleProfile(archetype, Math.max(0, v - eps));
  const p1 = sampleProfile(archetype, Math.min(1, v + eps));
  const dr = p1.r - p0.r;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dy, dr) || 1;
  // Outward normal in (r, y) plane is (dy, -dr)
  const nr = dy / len;
  const ny = -dr / len;
  return new THREE.Vector3(Math.cos(theta) * nr, ny, Math.sin(theta) * nr).normalize();
}

/**
 * Generates watertight organic ceramic shard partitions covering the vessel body.
 * Adjacent shards share exact canonical jagged fracture edges so zero gaps ever appear!
 */
export function generateVesselLevel(level) {
  const lvl = Math.max(1, Math.floor(level));
  const archIndex = (lvl - 1) % VESSEL_ARCHETYPES.length;
  const archetype = VESSEL_ARCHETYPES[archIndex];
  const seed = lvl * 7919 + archIndex * 3571 + 104729;
  const rng = mulberry32(seed);

  // Friendly shard progression: Level 1 = 6 shards (2x3), scaling smoothly up to 14
  let rows = 2;
  let cols = 3;
  if (lvl === 1) { rows = 2; cols = 3; }      // 6
  else if (lvl === 2) { rows = 2; cols = 4; } // 8
  else if (lvl === 3) { rows = 3; cols = 3; } // 9
  else if (lvl === 4) { rows = 2; cols = 4; } // 8
  else if (lvl === 5) { rows = 3; cols = 3; } // 9
  else if (lvl <= 7) { rows = 3; cols = 4; }  // 12
  else { rows = 3; cols = Math.min(5, 4 + Math.floor((lvl - 8) / 5)); }

  const vMin = 0.04;
  const vMax = 0.94;
  const vSpan = vMax - vMin;

  // Build organic grid corners [row][col] wrapping around 2π
  const grid = [];
  for (let r = 0; r <= rows; r++) {
    const rowPts = [];
    const baseV = vMin + (vSpan * r) / rows;
    const isEdge = r === 0 || r === rows;
    const stagger = (r % 2 === 1 && !isEdge) ? (Math.PI / cols) * 0.42 : 0;
    for (let c = 0; c < cols; c++) {
      const baseT = (c / cols) * Math.PI * 2 + stagger;
      const jitterT = isEdge ? 0 : (rng() - 0.5) * (Math.PI * 2 / cols) * 0.22;
      const jitterV = isEdge ? 0 : (rng() - 0.5) * (vSpan / rows) * 0.22;
      rowPts.push({ theta: baseT + jitterT, v: baseV + jitterV });
    }
    grid.push(rowPts);
  }

  // Build canonical jagged edges between corner keys so shared cracks match identically
  const edgeCache = new Map();
  function getJaggedEdge(a, b, r1, c1, r2, c2, isBoundary = false) {
    // Wrap-aware delta theta
    let dT = b.theta - a.theta;
    while (dT > Math.PI) dT -= Math.PI * 2;
    while (dT < -Math.PI) dT += Math.PI * 2;
    const dV = b.v - a.v;

    if (isBoundary) {
      // Smooth rim curves along top/bottom lips
      const pts = [];
      const steps = 4;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        pts.push({ theta: a.theta + dT * u, v: a.v + dV * u });
      }
      return pts;
    }

    const kFwd = `${r1},${c1}->${r2},${c2}`;
    const kRev = `${r2},${c2}->${r1},${c1}`;
    if (edgeCache.has(kFwd)) return edgeCache.get(kFwd);
    if (edgeCache.has(kRev)) return [...edgeCache.get(kRev)].reverse();

    // Generate 3-segment organic crack polyline
    const lenT = dT;
    const lenV = dV;
    const nT = -lenV * 0.18;
    const nV = lenT * 0.045;
    const pts = [];
    const segs = 3;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const off = (i === 0 || i === segs) ? 0 : (rng() - 0.5) * 1.1;
      pts.push({
        theta: a.theta + lenT * u + nT * off,
        v: Math.max(vMin, Math.min(vMax, a.v + lenV * u + nV * off)),
      });
    }
    edgeCache.set(kFwd, pts);
    return pts;
  }

  const shards = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cn = (c + 1) % cols;
      const bl = grid[r][c];
      const br = grid[r][cn];
      const tr = grid[r + 1][cn];
      const tl = grid[r + 1][c];

      const botEdge = getJaggedEdge(bl, br, r, c, r, cn, r === 0);
      const rightEdge = getJaggedEdge(br, tr, r, cn, r + 1, cn, false);
      const topEdge = getJaggedEdge(tr, tl, r + 1, cn, r + 1, c, r + 1 === rows);
      const leftEdge = getJaggedEdge(tl, bl, r + 1, c, r, c, false);

      // Build continuous unwrapped boundary polygon in (theta, v)
      const boundary = [];
      const appendEdge = (edge) => {
        for (let i = 0; i < edge.length - 1; i++) {
          const p = edge[i];
          if (boundary.length === 0) {
            boundary.push({ theta: p.theta, v: p.v });
          } else {
            const prev = boundary[boundary.length - 1];
            let nt = p.theta;
            while (nt - prev.theta > Math.PI) nt -= Math.PI * 2;
            while (nt - prev.theta < -Math.PI) nt += Math.PI * 2;
            boundary.push({ theta: nt, v: p.v });
          }
        }
      };
      appendEdge(botEdge);
      appendEdge(rightEdge);
      appendEdge(topEdge);
      appendEdge(leftEdge);

      // Compute centroid in (theta, v)
      let sumT = 0;
      let sumV = 0;
      for (const p of boundary) {
        sumT += p.theta;
        sumV += p.v;
      }
      const centerTheta = sumT / boundary.length;
      const centerV = sumV / boundary.length;

      const targetPos = surfacePoint(archetype, centerTheta, centerV, 0.04);
      const targetNormal = surfaceNormal(archetype, centerTheta, centerV);

      shards.push({
        id: shards.length,
        row: r,
        col: c,
        boundary,
        centerTheta,
        centerV,
        targetPos,
        targetNormal,
        // Best Y-rotation to bring this shard directly toward +Z camera
        idealRotY: -Math.atan2(targetNormal.x, targetNormal.z),
        isPlaced: false,
      });
    }
  }

  // Shuffle presentation order deterministically so left/right trays look varied
  for (let i = shards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shards[i], shards[j]] = [shards[j], shards[i]];
  }
  shards.forEach((s, idx) => { s.order = idx; });

  return {
    level: lvl,
    archetype,
    seed,
    shards,
    totalShards: shards.length,
  };
}

/**
 * Generates crisp 1024x1024 ornate ancient ceramic glaze + matching bump map!
 * All shards sample directly from this continuous UV sheet so artwork aligns perfectly!
 */
export function createVesselTextures(theme, seed = 42) {
  const rng = mulberry32(seed + 991);
  const W = 1024;
  const H = 1024;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 1. Rich layered ceramic glaze base gradient
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.0, theme.glazeDark);
  bg.addColorStop(0.18, theme.glazeBase);
  bg.addColorStop(0.45, theme.glazeAccent);
  bg.addColorStop(0.68, theme.glazeBase);
  bg.addColorStop(0.88, theme.glazeWarm);
  bg.addColorStop(1.0, theme.glazeDark);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical painterly glaze streaks
  for (let i = 0; i < 65; i++) {
    const x = rng() * W;
    const w = 8 + rng() * 28;
    const g = ctx.createLinearGradient(x, 0, x, H);
    const alpha = 0.04 + rng() * 0.06;
    g.addColorStop(0, `rgba(255,255,255,0)`);
    g.addColorStop(0.5, rng() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`);
    g.addColorStop(1, `rgba(255,255,255,0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, H);
  }

  // 2. Band 1: Upper decorative golden neck band & Greek meander
  const drawBand = (y, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, y, W, h);
  };

  // Top mouth gold collar
  drawBand(0, 26, theme.goldColor);
  drawBand(28, 6, theme.glazeDark);
  drawBand(130, 8, theme.goldColor);
  drawBand(144, 64, theme.glazeDark);
  drawBand(214, 8, theme.goldColor);

  // Greek Key (Meander) ornament around upper neck
  ctx.strokeStyle = theme.goldColor;
  ctx.lineWidth = 5;
  const stepM = 64;
  for (let x = 0; x < W; x += stepM) {
    ctx.beginPath();
    ctx.moveTo(x + 6, 198);
    ctx.lineTo(x + 6, 156);
    ctx.lineTo(x + 48, 156);
    ctx.lineTo(x + 48, 190);
    ctx.lineTo(x + 22, 190);
    ctx.lineTo(x + 22, 170);
    ctx.lineTo(x + 36, 170);
    ctx.stroke();
  }

  // 3. Band 2: Shoulder lotus petals / gilded arches
  drawBand(268, 7, theme.goldColor);
  const petals = 16;
  const pw = W / petals;
  for (let i = 0; i < petals; i++) {
    const cx = (i + 0.5) * pw;
    ctx.save();
    ctx.fillStyle = i % 2 === 0 ? theme.glazeWarm : theme.glazeAccent;
    ctx.strokeStyle = theme.goldColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - pw * 0.44, 276);
    ctx.quadraticCurveTo(cx - pw * 0.46, 365, cx, 392);
    ctx.quadraticCurveTo(cx + pw * 0.46, 365, cx + pw * 0.44, 276);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner gold pearl dot
    ctx.fillStyle = theme.goldColor;
    ctx.beginPath();
    ctx.arc(cx, 326, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Main Belly: Ornate Gold Filigree Medallions & Scrolls (matches reference amphora richness!)
  drawBand(404, 14, theme.goldColor);
  drawBand(422, 8, theme.glazeDark);
  drawBand(710, 8, theme.glazeDark);
  drawBand(722, 14, theme.goldColor);

  const meds = 8;
  const mw = W / meds;
  for (let i = 0; i < meds; i++) {
    const cx = (i + 0.5) * mw;
    const cy = 568;

    // Swirling gold ribbon arcs
    ctx.strokeStyle = theme.goldColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.stroke();

    // Rich diamond medallion
    ctx.fillStyle = i % 2 === 0 ? theme.glazeWarm : theme.glazeAccent;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 68);
    ctx.quadraticCurveTo(cx + 38, cy - 28, cx + 52, cy);
    ctx.quadraticCurveTo(cx + 38, cy + 28, cx, cy + 68);
    ctx.quadraticCurveTo(cx - 38, cy + 28, cx - 52, cy);
    ctx.quadraticCurveTo(cx - 38, cy - 28, cx, cy - 68);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = theme.goldColor;
    ctx.stroke();

    // Inner star blossom
    ctx.fillStyle = theme.goldColor;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const rad = k % 2 === 0 ? 22 : 9;
      const px = cx + Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Flourish side curls
    ctx.strokeStyle = theme.goldColor;
    ctx.lineWidth = 3.5;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + sgn * 50, cy - 6);
      ctx.bezierCurveTo(cx + sgn * 74, cy - 52, cx + sgn * 78, cy - 92, cx + sgn * 48, cy - 96);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + sgn * 50, cy + 6);
      ctx.bezierCurveTo(cx + sgn * 74, cy + 52, cx + sgn * 78, cy + 92, cx + sgn * 48, cy + 96);
      ctx.stroke();
    }
  }

  // 5. Lower Chevron Zig-Zag Band
  ctx.strokeStyle = theme.goldColor;
  ctx.lineWidth = 6;
  ctx.beginPath();
  const zigs = 16;
  const zw = W / zigs;
  for (let i = 0; i <= zigs; i++) {
    const x = i * zw;
    const y = i % 2 === 0 ? 765 : 835;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Lower base lotus band + gilded foot collar
  drawBand(858, 8, theme.goldColor);
  for (let i = 0; i < 20; i++) {
    const cx = (i + 0.5) * (W / 20);
    ctx.fillStyle = theme.goldColor;
    ctx.beginPath();
    ctx.moveTo(cx, 882);
    ctx.lineTo(cx + 12, 946);
    ctx.lineTo(cx - 12, 946);
    ctx.closePath();
    ctx.fill();
  }
  drawBand(968, 56, theme.goldColor);
  drawBand(962, 6, theme.glazeDark);

  // Subtle glaze craquelure (fine porcelain aging lines)
  ctx.strokeStyle = 'rgba(255, 250, 230, 0.08)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 42; i++) {
    let x = rng() * W;
    let y = rng() * H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rng() - 0.5) * 44;
      y += (rng() - 0.5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const colorTex = new THREE.CanvasTexture(canvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.ClampToEdgeWrapping;
  colorTex.anisotropy = 4;

  // Matching lightweight bump map (512x512)
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d');
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);
  bCtx.drawImage(canvas, 0, 0, 512, 512);
  const bumpTex = new THREE.CanvasTexture(bCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.ClampToEdgeWrapping;

  return { colorTex, bumpTex };
}

/**
 * Generates weathered carved travertine stone texture for the 3-tier altar plinth.
 */
export function createStoneTextures(theme) {
  const rng = mulberry32(1337);
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = theme.stoneBase;
  ctx.fillRect(0, 0, size, size);

  // Stone grain & speckles
  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 5;
    ctx.fillStyle = rng() > 0.45 ? `rgba(255,248,225,${0.05 + rng() * 0.08})` : `rgba(20,18,12,${0.06 + rng() * 0.1})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle carved ancient vertical relief blocks
  ctx.strokeStyle = theme.stoneDark;
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.28;
  for (let x = 0; x < size; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.22;
  for (let y = 0; y < size; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Moss patches creeping on stone
  ctx.fillStyle = theme.mossColor;
  for (let i = 0; i < 18; i++) {
    const x = rng() * size;
    const y = size * (0.65 + rng() * 0.35);
    const rx = 10 + rng() * 24;
    const ry = 6 + rng() * 14;
    ctx.globalAlpha = 0.3 + rng() * 0.35;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
