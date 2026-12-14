import * as THREE from "three";

// =============================================================================
// Motor Imagine 2D -> Obiect 3D PBR (cu cache LRU, fallback text & Photo-Relief)
// =============================================================================

const MAX_CACHE_ENTRIES = 40;
const ANALYSIS_CACHE = new Map();
const INFLIGHT_PROMISES = new Map();

const COLOR_DICTIONARY = [
  {
    pattern: /\b(rosu|rosie|rosii|roscat|carmin|stacojiu|crimson|red)\b/,
    hex: 0x9b3b32,
    secondary: 0x3b2622,
    isDark: false,
    isMetallicHint: false,
  },
  {
    pattern: /\b(bordo|visiniu|visinie|burgundy|grena|pruna)\b/,
    hex: 0x5c2329,
    secondary: 0xb6925c,
    isDark: true,
    isMetallicHint: false,
  },
  {
    pattern: /\b(bleumarin|navy|indigo|albastru\s+inchis|marin)\b/,
    hex: 0x26394d,
    secondary: 0xb6925c,
    isDark: true,
    isMetallicHint: false,
  },
  {
    pattern: /\b(albastru|albastra|albastre|cobalt|bleu|azur|blue)\b/,
    hex: 0x395c7a,
    secondary: 0xd8cfc2,
    isDark: false,
    isMetallicHint: false,
  },
  {
    pattern: /\b(turcoaz|petrol|teal|cyan|acvamarin)\b/,
    hex: 0x2f6868,
    secondary: 0xc29c6e,
    isDark: false,
    isMetallicHint: false,
  },
  {
    pattern: /\b(verde|smarald|kaki|olive|masliniu|salvie|mint|green)\b/,
    hex: 0x355342,
    secondary: 0xb6925c,
    isDark: false,
    isMetallicHint: false,
  },
  {
    pattern: /\b(galben|galbena|mustar|ocru|chihlimbar|yellow)\b/,
    hex: 0xb88f3b,
    secondary: 0x342c24,
    isDark: false,
    isMetallicHint: false,
  },
  {
    pattern: /\b(portocaliu|portocalie|teracota|corai|cupru|orange|copper)\b/,
    hex: 0xa6583a,
    secondary: 0x2f2a27,
    isDark: false,
    isMetallicHint: false,
  },
  {
    pattern: /\b(roz|somon|pudrat|pink|blush)\b/,
    hex: 0xb87b7e,
    secondary: 0xe6dfd3,
    isDark: false,
    isMetallicHint: false,
  },
  {
    pattern: /\b(mov|violet|lila|lavanda|purple)\b/,
    hex: 0x5d456b,
    secondary: 0xd8cfc2,
    isDark: true,
    isMetallicHint: false,
  },
  {
    pattern: /\b(negru|neagra|negre|carbon|grafit|antracit|obsidian|black)\b/,
    hex: 0x252423,
    secondary: 0x8e7248,
    isDark: true,
    isMetallicHint: false,
  },
  {
    pattern: /\b(alb|alba|albe|crem|ivory|fildes|alabastru|perla|white)\b/,
    hex: 0xeae4da,
    secondary: 0x8c6d46,
    isDark: false,
    isMetallicHint: false,
  },
  {
    pattern: /\b(argintiu|argintie|inox|crom|cromat|aluminiu|titan|silver)\b/,
    hex: 0xc8ccd2,
    secondary: 0x3c3e42,
    isDark: false,
    isMetallicHint: true,
  },
  {
    pattern: /\b(gri|cenusiu|cenusie|metalic|gunmetal|grey|gray)\b/,
    hex: 0x6f7378,
    secondary: 0xb6925c,
    isDark: false,
    isMetallicHint: true,
  },
  {
    pattern: /\b(auriu|aurie|bronz|alama|sampanie|gold|brass)\b/,
    hex: 0xb6925c,
    secondary: 0x292522,
    isDark: false,
    isMetallicHint: true,
  },
  {
    pattern: /\b(maro|castaniu|nuc|stejar|cognac|espresso|ciocolatiu|caramel|brown)\b/,
    hex: 0x5b3d2a,
    secondary: 0xc4a274,
    isDark: true,
    isMetallicHint: false,
  },
  {
    pattern: /\b(bej|nisip|cappuccino|taupe|natur|in|beige)\b/,
    hex: 0xc8b89f,
    secondary: 0x4e3b2c,
    isDark: false,
    isMetallicHint: false,
  },
];

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return { h, s, l };
}

function hslToHex(h, s, l) {
  const color = new THREE.Color();
  color.setHSL(
    ((h % 1) + 1) % 1,
    Math.min(Math.max(s, 0), 1),
    Math.min(Math.max(l, 0), 1)
  );
  return color.getHex();
}

/**
 * Normalizează o culoare extrasă din pixeli astfel încât să arate editorial și PBR
 * (elimină neonul strident și extremele clipping-ului, păstrând fidel nuanța reală).
 */
function editorializeRgb(r, g, b) {
  const { h, s, l } = rgbToHsl(r, g, b);
  const clampedS = s > 0.62 ? 0.62 - (s - 0.62) * 0.15 : s;
  const clampedL = Math.min(Math.max(l, 0.14), 0.86);
  return {
    hex: hslToHex(h, clampedS, clampedL),
    h,
    s: clampedS,
    l: clampedL,
  };
}

function deriveComplementaryEditorial(h, s, l) {
  if (s < 0.14) {
    return l < 0.42 ? 0xb6925c : 0x3b3530;
  }
  const shiftH = (h + 0.08) % 1;
  const targetL = l < 0.45 ? Math.min(l + 0.26, 0.78) : Math.max(l - 0.24, 0.2);
  const targetS = Math.min(s * 0.72, 0.44);
  return hslToHex(shiftH, targetS, targetL);
}

function getCache(url) {
  if (!ANALYSIS_CACHE.has(url)) return null;
  const entry = ANALYSIS_CACHE.get(url);
  // Refresh LRU recency
  ANALYSIS_CACHE.delete(url);
  ANALYSIS_CACHE.set(url, entry);
  return entry;
}

function setCache(url, value) {
  if (ANALYSIS_CACHE.has(url)) {
    ANALYSIS_CACHE.delete(url);
  } else if (ANALYSIS_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ANALYSIS_CACHE.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = ANALYSIS_CACHE.get(oldestKey);
      ANALYSIS_CACHE.delete(oldestKey);
      evicted?.photoTexture?.dispose();
      evicted?.bumpTexture?.dispose();
    }
  }
  ANALYSIS_CACHE.set(url, value);
}

/**
 * Extrage indicii cromatice instant din titlul și descrierea produsului
 * ca fallback imediat înainte de încărcarea imaginii sau la blocaj CORS.
 */
export function extractColorHintsFromText(produs) {
  const text = normalizeText(`${produs?.titlu ?? ""} ${produs?.descriere ?? ""}`);
  if (!text.trim()) return null;

  const matches = [];
  for (const entry of COLOR_DICTIONARY) {
    const found = entry.pattern.exec(text);
    if (found) {
      matches.push({ index: found.index, entry });
    }
  }

  if (matches.length === 0) return null;
  matches.sort((a, b) => a.index - b.index);

  const primary = matches[0].entry;
  const secondary = matches[1]?.entry;

  return {
    primaryHex: primary.hex,
    secondaryHex: secondary ? secondary.hex : primary.secondary,
    isDark: primary.isDark,
    isMetallicHint: primary.isMetallicHint,
    source: "text",
    ready: true,
  };
}

function drawCoverImage(ctx, img, size) {
  const iw = img.naturalWidth || img.width || size;
  const ih = img.naturalHeight || img.height || size;
  const scale = Math.max(size / iw, size / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (size - dw) * 0.5;
  const dy = (size - dh) * 0.5;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function buildPhotoAndBumpTextures(img) {
  const size = 256;

  // 1. Photo texture 256×256 (cover crop curat, SRGBColorSpace, shared = true)
  const photoCanvas = document.createElement("canvas");
  photoCanvas.width = size;
  photoCanvas.height = size;
  const pCtx = photoCanvas.getContext("2d");
  if (pCtx) {
    pCtx.fillStyle = "#ebe6dc";
    pCtx.fillRect(0, 0, size, size);
    drawCoverImage(pCtx, img, size);
  }
  const photoTexture = new THREE.CanvasTexture(photoCanvas);
  photoTexture.colorSpace = THREE.SRGBColorSpace;
  photoTexture.anisotropy = 4;
  photoTexture.userData = { shared: true };
  photoTexture.needsUpdate = true;

  // 2. Bump texture 256×256 derivat din luminanță & relief local (NoColorSpace, shared = true)
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (pCtx && bCtx) {
    const src = pCtx.getImageData(0, 0, size, size).data;
    const lum = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
      const idx = i * 4;
      lum[i] =
        (0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2]) / 255;
    }

    const outImg = bCtx.createImageData(size, size);
    const out = outImg.data;
    for (let y = 0; y < size; y++) {
      const ym = y > 0 ? y - 1 : 0;
      const yp = y < size - 1 ? y + 1 : size - 1;
      for (let x = 0; x < size; x++) {
        const xm = x > 0 ? x - 1 : 0;
        const xp = x < size - 1 ? x + 1 : size - 1;
        const c = y * size + x;
        const avg =
          (lum[ym * size + x] +
            lum[yp * size + x] +
            lum[y * size + xm] +
            lum[y * size + xp]) *
          0.25;
        // Combinație de luminanță de bază + detaliu de micro-relief (Photo-Relief 2.5D)
        const detail = lum[c] - avg;
        const heightVal = Math.min(
          Math.max(0.5 + (lum[c] - 0.5) * 0.58 + detail * 1.45, 0),
          1
        );
        const v = Math.round(heightVal * 255);
        const idx = c * 4;
        out[idx] = v;
        out[idx + 1] = v;
        out[idx + 2] = v;
        out[idx + 3] = 255;
      }
    }
    bCtx.putImageData(outImg, 0, 0);
  }

  const bumpTexture = new THREE.CanvasTexture(bumpCanvas);
  bumpTexture.colorSpace = THREE.NoColorSpace;
  bumpTexture.anisotropy = 4;
  bumpTexture.userData = { shared: true };
  bumpTexture.needsUpdate = true;

  return { photoTexture, bumpTexture };
}

// =============================================================================
// Segmentare siluetă obiect + Distance Field -> Sculptură 3D Voluminoasă PBR
// =============================================================================

function sampleBilinearGrid(grid, size, u, v) {
  const fx = Math.max(0, Math.min(size - 1.001, u * (size - 1)));
  const fy = Math.max(0, Math.min(size - 1.001, v * (size - 1)));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(size - 1, x0 + 1);
  const y1 = Math.min(size - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const a = grid[y0 * size + x0];
  const b = grid[y0 * size + x1];
  const c = grid[y1 * size + x0];
  const d = grid[y1 * size + x1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

function morphDilate(mask, size) {
  const out = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let any = 0;
      for (let dy = -1; dy <= 1 && !any; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= size) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= size) continue;
          if (mask[ny * size + nx]) {
            any = 1;
            break;
          }
        }
      }
      out[y * size + x] = any;
    }
  }
  return out;
}

function morphErode(mask, size) {
  const out = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let all = 1;
      for (let dy = -1; dy <= 1 && all; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= size) {
          all = 0;
          break;
        }
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= size || !mask[ny * size + nx]) {
            all = 0;
            break;
          }
        }
      }
      out[y * size + x] = all;
    }
  }
  return out;
}

function fillInternalHoles(mask, size) {
  const visited = new Uint8Array(size * size);
  const queue = new Int32Array(size * size);
  let head = 0;
  let tail = 0;

  const enqueueIfZero = (x, y) => {
    const idx = y * size + x;
    if (!mask[idx] && !visited[idx]) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < size; x++) {
    enqueueIfZero(x, 0);
    enqueueIfZero(x, size - 1);
  }
  for (let y = 1; y < size - 1; y++) {
    enqueueIfZero(0, y);
    enqueueIfZero(size - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % size;
    const cy = (cur - cx) / size;
    if (cx > 0) enqueueIfZero(cx - 1, cy);
    if (cx < size - 1) enqueueIfZero(cx + 1, cy);
    if (cy > 0) enqueueIfZero(cx, cy - 1);
    if (cy < size - 1) enqueueIfZero(cx, cy + 1);
  }

  const out = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) {
    out[i] = visited[i] ? 0 : 1;
  }
  return out;
}

function keepPrimaryComponent(mask, size) {
  const labels = new Int32Array(size * size);
  const queue = new Int32Array(size * size);
  const half = size * 0.5;
  let bestLabel = 0;
  let bestScore = -1;
  let bestCount = 0;
  let nextLabel = 1;

  for (let i = 0; i < size * size; i++) {
    if (!mask[i] || labels[i]) continue;
    const label = nextLabel++;
    let head = 0;
    let tail = 0;
    labels[i] = label;
    queue[tail++] = i;
    let count = 0;
    let sumX = 0;
    let sumY = 0;

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % size;
      const cy = (cur - cx) / size;
      count++;
      sumX += cx;
      sumY += cy;

      const tryNeighbor = (nx, ny) => {
        const nIdx = ny * size + nx;
        if (mask[nIdx] && !labels[nIdx]) {
          labels[nIdx] = label;
          queue[tail++] = nIdx;
        }
      };
      if (cx > 0) tryNeighbor(cx - 1, cy);
      if (cx < size - 1) tryNeighbor(cx + 1, cy);
      if (cy > 0) tryNeighbor(cx, cy - 1);
      if (cy < size - 1) tryNeighbor(cx, cy + 1);
    }

    const avgX = sumX / count;
    const avgY = sumY / count;
    const centerDist = Math.hypot((avgX - half) / half, (avgY - half) / half);
    const score = count * Math.max(0.2, 1.35 - centerDist * 0.75);
    if (score > bestScore) {
      bestScore = score;
      bestLabel = label;
      bestCount = count;
    }
  }

  const out = new Uint8Array(size * size);
  if (bestLabel > 0) {
    for (let i = 0; i < size * size; i++) {
      if (labels[i] === bestLabel) out[i] = 1;
    }
  }
  return { mask: out, count: bestCount };
}

function computeDistanceField(mask, size) {
  const inf = 1e6;
  const dist = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    dist[i] = mask[i] ? inf : 0;
  }

  // Pass 1: sus-stânga -> jos-dreapta
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[idx - 1] + 1);
      if (y > 0) d = Math.min(d, dist[idx - size] + 1);
      if (x > 0 && y > 0) d = Math.min(d, dist[idx - size - 1] + 1.414);
      if (x < size - 1 && y > 0) d = Math.min(d, dist[idx - size + 1] + 1.414);
      dist[idx] = d;
    }
  }

  // Pass 2: jos-dreapta -> sus-stânga
  let maxDist = 1;
  for (let y = size - 1; y >= 0; y--) {
    for (let x = size - 1; x >= 0; x--) {
      const idx = y * size + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x < size - 1) d = Math.min(d, dist[idx + 1] + 1);
      if (y < size - 1) d = Math.min(d, dist[idx + size] + 1);
      if (x < size - 1 && y < size - 1) d = Math.min(d, dist[idx + size + 1] + 1.414);
      if (x > 0 && y < size - 1) d = Math.min(d, dist[idx + size - 1] + 1.414);
      dist[idx] = d;
      if (d < inf && d > maxDist) maxDist = d;
    }
  }

  for (let i = 0; i < size * size; i++) {
    dist[i] = dist[i] >= inf ? 0 : dist[i] / maxDist;
  }
  return dist;
}

function traceMooreContour(mask, size) {
  // Găsim primul pixel 1 (scanare rând cu rând)
  let startX = -1;
  let startY = -1;
  outer: for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      if (mask[y * size + x]) {
        startX = x;
        startY = y;
        break outer;
      }
    }
  }
  if (startX < 0) return null;

  // 8 vecini în sens orar: N, NE, E, SE, S, SW, W, NW
  const dx = [0, 1, 1, 1, 0, -1, -1, -1];
  const dy = [-1, -1, 0, 1, 1, 1, 0, -1];

  const points = [[startX, startY]];
  let cx = startX;
  let cy = startY;
  // Venim din vest (vecinul W = index 6 era 0)
  let backtrackDir = 6;
  const maxSteps = size * size * 2;

  for (let step = 0; step < maxSteps; step++) {
    let found = false;
    const startDir = (backtrackDir + 1) % 8;
    for (let k = 0; k < 8; k++) {
      const dir = (startDir + k) % 8;
      const nx = cx + dx[dir];
      const ny = cy + dy[dir];
      if (nx >= 0 && nx < size && ny >= 0 && ny < size && mask[ny * size + nx]) {
        cx = nx;
        cy = ny;
        backtrackDir = (dir + 4) % 8;
        found = true;
        break;
      }
    }
    if (!found) break;
    if (cx === startX && cy === startY && points.length > 4) break;
    points.push([cx, cy]);
  }

  return points.length >= 8 ? points : null;
}

function simplifyClosedPolygon(points, epsilon) {
  if (points.length <= 8) return points;
  const sqDistToSeg = (p, a, b) => {
    let vx = b[0] - a[0];
    let vy = b[1] - a[1];
    let wx = p[0] - a[0];
    let wy = p[1] - a[1];
    const c1 = vx * wx + vy * wy;
    if (c1 <= 0) return wx * wx + wy * wy;
    const c2 = vx * vx + vy * vy;
    if (c2 <= c1) {
      const dx = p[0] - b[0];
      const dy = p[1] - b[1];
      return dx * dx + dy * dy;
    }
    const t = c1 / c2;
    const px = a[0] + t * vx;
    const py = a[1] + t * vy;
    return (p[0] - px) ** 2 + (p[1] - py) ** 2;
  };

  const dp = (pts, epsSq) => {
    if (pts.length <= 2) return pts;
    let maxD = 0;
    let idx = 0;
    const last = pts.length - 1;
    for (let i = 1; i < last; i++) {
      const d = sqDistToSeg(pts[i], pts[0], pts[last]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > epsSq) {
      const left = dp(pts.slice(0, idx + 1), epsSq);
      const right = dp(pts.slice(idx), epsSq);
      return [...left.slice(0, -1), ...right];
    }
    return [pts[0], pts[last]];
  };

  // Împărțim conturul închis în 2 jumătăți la punctul cel mai depărtat de p[0]
  let farIdx = Math.floor(points.length / 2);
  let farDist = -1;
  for (let i = 1; i < points.length; i++) {
    const d = (points[i][0] - points[0][0]) ** 2 + (points[i][1] - points[0][1]) ** 2;
    if (d > farDist) {
      farDist = d;
      farIdx = i;
    }
  }
  const epsSq = epsilon * epsilon;
  const h1 = dp(points.slice(0, farIdx + 1), epsSq);
  const h2 = dp([...points.slice(farIdx), points[0]], epsSq);
  return [...h1.slice(0, -1), ...h2.slice(0, -1)];
}

function smoothClosedChaikin(points, iterations = 2) {
  let pts = points;
  for (let it = 0; it < iterations; it++) {
    if (pts.length < 4) break;
    const next = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % n];
      next.push([0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]]);
      next.push([0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]]);
    }
    pts = next;
    if (pts.length > 96) break;
  }
  return pts;
}

function extractObjectSilhouette(img) {
  const size = 80;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  drawCoverImage(ctx, img, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const total = size * size;
  const lum = new Float32Array(total);
  let transparentCount = 0;
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (data[p + 3] < 128) transparentCount++;
    lum[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
  }

  let fgMask = new Uint8Array(total);

  // 1. Caz ideal: PNG transparent -> siluetă exactă din canalul alpha
  if (transparentCount / total >= 0.12) {
    for (let i = 0; i < total; i++) {
      fgMask[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
    }
  } else {
    // 2. Gradient Sobel pentru detectarea muchiilor tari ale obiectului
    const grad = new Float32Array(total);
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const tl = lum[(y - 1) * size + (x - 1)];
        const tc = lum[(y - 1) * size + x];
        const tr = lum[(y - 1) * size + (x + 1)];
        const ml = lum[y * size + (x - 1)];
        const mr = lum[y * size + (x + 1)];
        const bl = lum[(y + 1) * size + (x - 1)];
        const bc = lum[(y + 1) * size + x];
        const br = lum[(y + 1) * size + (x + 1)];
        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        grad[y * size + x] = Math.min(1, Math.hypot(gx, gy) * 0.5);
      }
    }

    // Estimare culoare + varianță bordură exterioară (inel de 2px)
    let br = 0;
    let bg = 0;
    let bb = 0;
    let bCount = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (x >= 2 && x < size - 2 && y >= 2 && y < size - 2) continue;
        const p = (y * size + x) * 4;
        br += data[p];
        bg += data[p + 1];
        bb += data[p + 2];
        bCount++;
      }
    }
    const meanR = br / bCount;
    const meanG = bg / bCount;
    const meanB = bb / bCount;

    let spreadSum = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (x >= 2 && x < size - 2 && y >= 2 && y < size - 2) continue;
        const p = (y * size + x) * 4;
        spreadSum +=
          Math.abs(data[p] - meanR) +
          Math.abs(data[p + 1] - meanG) +
          Math.abs(data[p + 2] - meanB);
      }
    }
    const borderSpread = spreadSum / bCount;
    const borderThresh = Math.min(105, Math.max(46, borderSpread * 1.9 + 24));

    // Pass A: BFS din margini cu oprire pe muchie Sobel + urmărire halou/gradient moale
    const bgMask = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;
    const markBg = (x, y) => {
      const idx = y * size + x;
      if (!bgMask[idx]) {
        bgMask[idx] = 1;
        queue[tail++] = idx;
      }
    };
    for (let x = 0; x < size; x++) {
      markBg(x, 0);
      markBg(x, size - 1);
    }
    for (let y = 1; y < size - 1; y++) {
      markBg(0, y);
      markBg(size - 1, y);
    }

    const half = size * 0.5;
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % size;
      const cy = (cur - cx) / size;
      const cp = cur * 4;
      const cr = data[cp];
      const cg = data[cp + 1];
      const cb = data[cp + 2];

      const tryExpand = (nx, ny) => {
        if (nx <= 0 || nx >= size - 1 || ny <= 0 || ny >= size - 1) return;
        const nIdx = ny * size + nx;
        if (bgMask[nIdx]) return;
        const np = nIdx * 4;
        const nr = data[np];
        const ng = data[np + 1];
        const nb = data[np + 2];
        const gVal = grad[nIdx];
        const dBorder =
          Math.abs(nr - meanR) + Math.abs(ng - meanG) + Math.abs(nb - meanB);
        const dStep = Math.abs(nr - cr) + Math.abs(ng - cg) + Math.abs(nb - cb);
        const rNorm = Math.hypot((nx - half) / half, (ny - half) / half);

        const matchesBorder = dBorder < borderThresh && gVal < 0.24;
        const smoothHalo =
          dStep < 22 &&
          gVal < 0.14 &&
          dBorder < borderThresh * 2.4 &&
          rNorm > 0.26;
        if (matchesBorder || smoothHalo) {
          bgMask[nIdx] = 1;
          queue[tail++] = nIdx;
        }
      };

      tryExpand(cx - 1, cy);
      tryExpand(cx + 1, cy);
      tryExpand(cx, cy - 1);
      tryExpand(cx, cy + 1);
    }

    let fgCount = 0;
    for (let i = 0; i < total; i++) {
      const isFg = bgMask[i] ? 0 : 1;
      fgMask[i] = isFg;
      fgCount += isFg;
    }

    // Pass B: Fallback contrast central vs periferie (pt. poze cu halou intens/iluminare dramatică)
    const ratioA = fgCount / total;
    if (ratioA > 0.68 || ratioA < 0.06) {
      const scores = new Float32Array(total);
      let sSum = 0;
      let sSqSum = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const idx = y * size + x;
          const p = idx * 4;
          const dBorder =
            (Math.abs(data[p] - meanR) +
              Math.abs(data[p + 1] - meanG) +
              Math.abs(data[p + 2] - meanB)) /
            765;
          const rNorm = Math.hypot((x - half) / half, (y - half) / half);
          const centerPrior = Math.max(0, 1 - rNorm * 0.95);
          const s = dBorder * 0.72 + centerPrior * 0.28;
          scores[idx] = s;
          sSum += s;
          sSqSum += s * s;
        }
      }
      const sMean = sSum / total;
      const sStd = Math.sqrt(Math.max(0, sSqSum / total - sMean * sMean));
      const cut = sMean + sStd * 0.45;
      for (let i = 0; i < total; i++) {
        fgMask[i] = scores[i] >= cut ? 1 : 0;
      }
    }
  }

  // Curățăm marginea de 1px ca conturul să fie mereu închis în interior
  for (let x = 0; x < size; x++) {
    fgMask[x] = 0;
    fgMask[(size - 1) * size + x] = 0;
  }
  for (let y = 0; y < size; y++) {
    fgMask[y * size] = 0;
    fgMask[y * size + (size - 1)] = 0;
  }

  // Închidere morfologică + umplere găuri interne + păstrarea obiectului principal din centru
  fgMask = morphErode(morphDilate(fgMask, size), size);
  fgMask = fillInternalHoles(fgMask, size);
  const { mask: cleanMask, count: cleanCount } = keepPrimaryComponent(fgMask, size);
  const areaRatio = cleanCount / total;
  if (areaRatio < 0.07 || areaRatio > 0.86) return null;

  const rawContour = traceMooreContour(cleanMask, size);
  if (!rawContour) return null;

  const simplified = simplifyClosedPolygon(rawContour, 1.25);
  const smooth = smoothClosedChaikin(simplified, 2);
  if (smooth.length < 6) return null;

  // Convertim punctele în coordonate centrate [-0.62, 0.62] și eliminăm duplicatele foarte apropiate
  const worldScale = 1.24;
  const pts = [];
  for (const [px, py] of smooth) {
    const wx = (px / (size - 1) - 0.5) * worldScale;
    const wy = (0.5 - py / (size - 1)) * worldScale;
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(wx - prev[0], wy - prev[1]) > 0.012) {
      pts.push([wx, wy]);
    }
  }
  if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.012) {
    pts.pop();
  }
  if (pts.length < 6) return null;

  // Calculăm aria semnată pentru orientare CCW
  let signedArea = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    signedArea += x1 * y2 - x2 * y1;
  }
  if (Math.abs(signedArea) < 0.03) return null;
  if (signedArea < 0) pts.reverse();

  const distField = computeDistanceField(cleanMask, size);

  return {
    size,
    worldScale,
    contourPoints: pts,
    distField,
    lumField: lum,
  };
}

function buildSculptedVolumeMesh(match) {
  const sil = match?.silhouette;
  if (!sil || !sil.contourPoints || sil.contourPoints.length < 6) return null;

  const shape = new THREE.Shape();
  shape.moveTo(sil.contourPoints[0][0], sil.contourPoints[0][1]);
  for (let i = 1; i < sil.contourPoints.length; i++) {
    shape.lineTo(sil.contourPoints[i][0], sil.contourPoints[i][1]);
  }
  shape.closePath();

  const baseDepth = 0.11;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: baseDepth,
    bevelEnabled: true,
    bevelThickness: 0.058,
    bevelSize: 0.042,
    bevelSegments: 5,
    curveSegments: 6,
  });
  geometry.translate(0, 0, -baseDepth * 0.5);

  // Inflație 3D reală (sculptură bombată din distance field + micro-relief din luminanță)
  // și mapare UV 1:1 cu photoTexture pe față & spate
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const invScale = 1 / sil.worldScale;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const u = Math.min(0.998, Math.max(0.002, vx * invScale + 0.5));
    const v = Math.min(0.998, Math.max(0.002, vy * invScale + 0.5));
    uv.setXY(i, u, v);

    const d = sampleBilinearGrid(sil.distField, sil.size, u, 1 - v);
    const lumVal = sampleBilinearGrid(sil.lumField, sil.size, u, 1 - v);
    const dome = Math.pow(Math.max(0, d), 0.62) * 0.165 + (lumVal - 0.5) * 0.032;
    const sign = vz >= 0 ? 1 : -1;
    pos.setZ(i, vz + sign * dome);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geometry.computeVertexNormals();

  // Material grup 0: fața & spatele sculpturii (textura reală a obiectului + bump PBR)
  const faceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: match.photoTexture || null,
    bumpMap: match.bumpTexture || null,
    bumpScale: 0.022,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.38,
    clearcoatRoughness: 0.22,
  });

  // Material grup 1: laterala extrudată & bevel în culoarea dominantă PBR a obiectului
  const sideMat = new THREE.MeshPhysicalMaterial({
    color: typeof match.primaryHex === "number" ? match.primaryHex : 0x8c7b68,
    roughness: match.isMetallicHint ? 0.28 : 0.38,
    metalness: match.isMetallicHint ? 0.52 : 0.08,
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
  });

  const mesh = new THREE.Mesh(geometry, [faceMat, sideMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // Normalizăm și ancorăm volumul 3D la dimensiunea ideală de expoziție pe soclu
  const box = new THREE.Box3().setFromObject(mesh);
  const sizeVec = new THREE.Vector3();
  const centerVec = new THREE.Vector3();
  box.getSize(sizeVec);
  box.getCenter(centerVec);

  const maxDim = Math.max(sizeVec.x, sizeVec.y, 0.01);
  const targetSpan = 1.24;
  const scaleFactor = targetSpan / maxDim;

  const holder = new THREE.Group();
  mesh.position.set(-centerVec.x, -box.min.y, -centerVec.z);
  holder.scale.setScalar(scaleFactor);
  holder.add(mesh);

  return holder;
}

function disposeTransientGroup(group, protectedMats = null) {
  group.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m || protectedMats?.has(m)) continue;
        for (const key of ["map", "bumpMap", "roughnessMap", "metalnessMap", "emissiveMap"]) {
          if (m[key] && !m[key].userData?.shared) {
            m[key].dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

function sampleImagePalette(img) {
  const sampleSize = 48;
  const canvas = document.createElement("canvas");
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  drawCoverImage(ctx, img, sampleSize);
  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

  // Estimăm culoarea medie a bordurii (primii 2 pixeli de pe margini) pentru a filtra fundalul
  let br = 0;
  let bg = 0;
  let bb = 0;
  let bCount = 0;
  for (let y = 0; y < sampleSize; y++) {
    for (let x = 0; x < sampleSize; x++) {
      if (x >= 2 && x < sampleSize - 2 && y >= 2 && y < sampleSize - 2) continue;
      const idx = (y * sampleSize + x) * 4;
      if (data[idx + 3] < 180) continue;
      br += data[idx];
      bg += data[idx + 1];
      bb += data[idx + 2];
      bCount++;
    }
  }
  const hasBorderBg = bCount > 0;
  const borderR = hasBorderBg ? br / bCount : 245;
  const borderG = hasBorderBg ? bg / bCount : 245;
  const borderB = hasBorderBg ? bb / bCount : 245;

  // Bucket-uri cuantizate: 12 nuanțe × 3 benzi de luminozitate + 3 benzi neutre
  const buckets = new Map();
  const addToBucket = (key, r, g, b, weight) => {
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { r: 0, g: 0, b: 0, w: 0 };
      buckets.set(key, bucket);
    }
    bucket.r += r * weight;
    bucket.g += g * weight;
    bucket.b += b * weight;
    bucket.w += weight;
  };

  let totalWeight = 0;
  let satSum = 0;
  let lumSum = 0;
  let lumSqSum = 0;

  let centerR = 0;
  let centerG = 0;
  let centerB = 0;
  let centerCount = 0;

  const half = sampleSize * 0.5;

  for (let y = 0; y < sampleSize; y++) {
    for (let x = 0; x < sampleSize; x++) {
      const idx = (y * sampleSize + x) * 4;
      const a = data[idx + 3];
      if (a < 180) continue;

      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.55) {
        centerR += r;
        centerG += g;
        centerB += b;
        centerCount++;
      }

      // Ignorăm bordura exterioară de fundal
      if (x < 2 || x >= sampleSize - 2 || y < 2 || y >= sampleSize - 2) {
        continue;
      }

      const { h, s, l } = rgbToHsl(r, g, b);

      // Ignorăm alb de studio foarte deschis (L > 0.92) sau negru pur cu saturație mică (L < 0.06)
      if ((l > 0.92 && s < 0.22) || (l < 0.06 && s < 0.22)) {
        continue;
      }

      // Ignorăm pixelii care coincid cu fundalul uniform al bordurii în zona exterioară
      if (hasBorderBg && dist > 0.52) {
        const bgDiff =
          Math.abs(r - borderR) + Math.abs(g - borderG) + Math.abs(b - borderB);
        if (bgDiff < 42) continue;
      }

      const centerWeight = Math.max(0.25, 1.35 - dist * 0.78);
      const satBoost = 1 + Math.min(s, 0.75) * 0.85;
      const weight = centerWeight * satBoost;

      totalWeight += weight;
      satSum += s * weight;
      lumSum += l * weight;
      lumSqSum += l * l * weight;

      let key;
      if (s < 0.14) {
        const neutralBand = l < 0.34 ? 0 : l < 0.68 ? 1 : 2;
        key = `n-${neutralBand}`;
      } else {
        const hueBin = Math.floor(h * 12) % 12;
        const lumBand = l < 0.36 ? 0 : l < 0.68 ? 1 : 2;
        key = `c-${hueBin}-${lumBand}`;
      }
      addToBucket(key, r, g, b, weight);
    }
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => b.w - a.w);

  let primaryInfo;
  if (sorted.length > 0) {
    const top = sorted[0];
    primaryInfo = editorializeRgb(top.r / top.w, top.g / top.w, top.b / top.w);
  } else if (centerCount > 0) {
    primaryInfo = editorializeRgb(
      centerR / centerCount,
      centerG / centerCount,
      centerB / centerCount
    );
  } else {
    primaryInfo = { hex: 0x8c7b68, h: 0.09, s: 0.15, l: 0.48 };
  }

  // Căutăm o culoare secundară distinctă din obiect
  let secondaryHex = null;
  const pCol = new THREE.Color(primaryInfo.hex);
  for (let i = 1; i < sorted.length; i++) {
    const cand = sorted[i];
    if (cand.w < (sorted[0]?.w ?? 1) * 0.12) break;
    const info = editorializeRgb(cand.r / cand.w, cand.g / cand.w, cand.b / cand.w);
    const cCol = new THREE.Color(info.hex);
    const diff =
      Math.abs(pCol.r - cCol.r) +
      Math.abs(pCol.g - cCol.g) +
      Math.abs(pCol.b - cCol.b);
    if (diff > 0.34) {
      secondaryHex = info.hex;
      break;
    }
  }
  if (secondaryHex === null) {
    secondaryHex = deriveComplementaryEditorial(
      primaryInfo.h,
      primaryInfo.s,
      primaryInfo.l
    );
  }

  const avgSat = totalWeight > 0 ? satSum / totalWeight : primaryInfo.s;
  const avgLum = totalWeight > 0 ? lumSum / totalWeight : primaryInfo.l;
  const variance =
    totalWeight > 0 ? Math.max(0, lumSqSum / totalWeight - avgLum * avgLum) : 0;
  const lumStdDev = Math.sqrt(variance);

  const isDark = primaryInfo.l < 0.34;
  const isMetallicHint = avgSat < 0.19 && lumStdDev > 0.2;

  return {
    primaryHex: primaryInfo.hex,
    secondaryHex,
    isDark,
    isMetallicHint,
  };
}

/**
 * Încarcă și analizează imaginea unui produs (cu cache LRU max 40 intrări și protecție CORS).
 * Returnează `{ primaryHex, secondaryHex, isDark, isMetallicHint, photoTexture, bumpTexture, ready }`.
 */
export function analyzeProductImage(url) {
  if (!url || typeof url !== "string") {
    return Promise.resolve({ ready: false });
  }
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    return Promise.resolve({ ready: false });
  }

  const cached = getCache(cleanUrl);
  if (cached) {
    return Promise.resolve(cached);
  }

  if (INFLIGHT_PROMISES.has(cleanUrl)) {
    return INFLIGHT_PROMISES.get(cleanUrl);
  }

  const promise = new Promise((resolve) => {
    if (typeof Image === "undefined" || typeof document === "undefined") {
      resolve({ ready: false });
      return;
    }

    const img = new Image();
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!result?.timedOut && !result?.loadError) {
        setCache(cleanUrl, result);
      }
      INFLIGHT_PROMISES.delete(cleanUrl);
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({ ready: false, timedOut: true });
    }, 8000);

    if (!/^data:/i.test(cleanUrl)) {
      img.crossOrigin = "anonymous";
    }
    img.decoding = "async";

    img.onload = () => {
      try {
        const palette = sampleImagePalette(img);
        if (!palette) {
          finish({ ready: false });
          return;
        }
        const { photoTexture, bumpTexture } = buildPhotoAndBumpTextures(img);
        const silhouette = extractObjectSilhouette(img);
        finish({
          ...palette,
          photoTexture,
          bumpTexture,
          silhouette,
          imageUrl: cleanUrl,
          source: "image",
          ready: true,
        });
      } catch {
        // Canvas tainted de CORS sau eroare de decodare — fallback curat fără crash
        finish({ ready: false, corsBlocked: true });
      }
    };

    img.onerror = () => {
      finish({ ready: false, loadError: true });
    };

    img.src = cleanUrl;
  });

  INFLIGHT_PROMISES.set(cleanUrl, promise);
  return promise;
}

function applyMatchToMaterials(root, match) {
  if (!root || !match || root.userData?.disposed) return;

  // 0. Upgrade automat Photo-Relief -> Sculptură 3D Voluminoasă decupată pe silueta obiectului
  if (match.silhouette && match.photoTexture) {
    let slotNode = null;
    root.traverse((node) => {
      if (!slotNode && node.userData?.photoSculptureSlot === true) {
        slotNode = node;
      }
    });
    if (slotNode && slotNode.userData.sculptedUrl !== (match.imageUrl || "ready")) {
      const sculpted = buildSculptedVolumeMesh(match);
      if (sculpted) {
        // Eliminăm curat placa dreptunghiulară provizorie din slot (protejând materialele folosite de piedestalul permanent)
        const slotNodes = new Set();
        slotNode.traverse((n) => slotNodes.add(n));
        const protectedMats = new Set();
        root.traverse((n) => {
          if (slotNodes.has(n) || !n.material) return;
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of mats) {
            if (m) protectedMats.add(m);
          }
        });
        const oldChildren = [...slotNode.children];
        for (const child of oldChildren) {
          slotNode.remove(child);
          disposeTransientGroup(child, protectedMats);
        }
        const pedestalTopY = slotNode.userData.pedestalTopY ?? -0.678;
        sculpted.position.set(0, pedestalTopY, 0.02);
        slotNode.add(sculpted);
        slotNode.userData.sculptedUrl = match.imageUrl || "ready";
      }
    }
  }

  const visited = new Set();
  const targetPrimary =
    typeof match.primaryHex === "number"
      ? new THREE.Color(match.primaryHex)
      : null;
  const targetSecondary =
    typeof match.secondaryHex === "number"
      ? new THREE.Color(match.secondaryHex)
      : null;

  root.traverse((node) => {
    if (!node.material) return;
    const list = Array.isArray(node.material) ? node.material : [node.material];

    for (const mat of list) {
      if (!mat || visited.has(mat)) continue;
      visited.add(mat);

      const ud = mat.userData || {};

      // Salvăm culoarea originală PBR la prima atingere pentru blend curat
      if (mat.color && ud.baseColorHex === undefined) {
        mat.userData = { ...ud, baseColorHex: mat.color.getHex() };
      }

      const role = mat.userData?.paintRole;
      const isPhotoSurface = mat.userData?.photoSurface === true;

      // 1. Suprafață foto (copertă carte, ecran monitor, deck skateboard, tablou Photo-Relief 2.5D)
      if (isPhotoSurface && match.photoTexture) {
        mat.map = match.photoTexture;
        if (mat.color) {
          mat.color.setHex(0xffffff);
        }
        if (mat.emissiveMap) {
          mat.emissiveMap = match.photoTexture;
          if (typeof mat.emissiveIntensity === "number") {
            mat.emissiveIntensity = Math.min(mat.emissiveIntensity, 0.28);
          }
        }
        if (mat.userData?.photoBump === true && match.bumpTexture) {
          mat.bumpMap = match.bumpTexture;
          mat.bumpScale = mat.userData?.photoBumpScale ?? 0.024;
        }
        mat.needsUpdate = true;
        continue;
      }

      // 2. Materiale etichetate paintRole = "primary" | "secondary"
      if ((role === "primary" || role === "secondary") && mat.color) {
        const targetColor = role === "primary" ? targetPrimary : targetSecondary;
        if (!targetColor) continue;

        const baseColor = new THREE.Color(mat.userData.baseColorHex);
        // Dacă materialul are deja o textură de lemn color (map), aplicăm un blend mai fin
        // ca să nu întunecăm excesiv fibra lemnului; altfel blend bogat 78–82%.
        const isTexturedWood = Boolean(mat.map && mat.userData?.isWood);
        const blendFactor = isTexturedWood
          ? role === "primary"
            ? 0.42
            : 0.34
          : role === "primary"
            ? 0.8
            : 0.75;

        mat.color.copy(baseColor).lerp(targetColor, blendFactor);

        // Nuanțare fină PBR pentru obiecte metalice detectate din imagine
        if (
          role === "primary" &&
          match.isMetallicHint &&
          !mat.userData?.nonMetallic &&
          typeof mat.metalness === "number" &&
          mat.metalness < 0.65
        ) {
          if (mat.userData.baseMetalness === undefined) {
            mat.userData.baseMetalness = mat.metalness;
            mat.userData.baseRoughness = mat.roughness;
          }
          mat.metalness = Math.min(mat.userData.baseMetalness + 0.16, 0.72);
          if (typeof mat.userData.baseRoughness === "number") {
            mat.roughness = Math.max(mat.userData.baseRoughness - 0.08, 0.18);
          }
        }

        mat.needsUpdate = true;
      }
    }
  });
}

/**
 * Sincronizează un obiect 3D creat cu imaginea și descrierea produsului:
 * - Aplică sincron cache-ul imaginii sau indiciile din text;
 * - Dacă imaginea nu e în cache, pornește analiza asincronă și actualizează curat
 *   cu gardă `if (root.userData?.disposed) return;`.
 */
export function applyImageMatchToObject(root, produs) {
  if (!root || root.userData?.disposed) return;

  const url = typeof produs?.imagine === "string" ? produs.imagine.trim() : "";

  // 1. Dacă analiza imaginii e deja în cache, o aplicăm sincron instant
  if (url) {
    const cached = getCache(url);
    if (cached && cached.ready) {
      applyMatchToMaterials(root, cached);
      return;
    }
  }

  // 2. Fallback sincron instant din text (titlu/descriere)
  const textHints = extractColorHintsFromText(produs);
  if (textHints) {
    applyMatchToMaterials(root, textHints);
  }

  // 3. Încărcare și analiză asincronă a imaginii reale
  if (url) {
    analyzeProductImage(url).then((result) => {
      if (!result || !result.ready || root.userData?.disposed) return;
      applyMatchToMaterials(root, result);
    });
  }
}
