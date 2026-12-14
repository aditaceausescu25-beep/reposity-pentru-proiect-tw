// Generator pur JS de cod QR scanabil conform ISO/IEC 18004
// Suport: Byte mode (UTF-8), Error Correction Level L, Versiunile 1..6 (până la 134 octeți), Mask 0.

const QUIET_ZONE = 4;

// Parametri ISO/IEC 18004 (Level L) pentru Versiunile 1..6:
// [version, size, totalDataCodewords, ecCodewordsPerBlock, numBlocks, maxBytes, alignmentCenters]
const VERSION_SPECS = [
  { version: 1, size: 21, dataCodewords: 19, ecPerBlock: 7, blocks: 1, maxBytes: 17, align: [] },
  { version: 2, size: 25, dataCodewords: 34, ecPerBlock: 10, blocks: 1, maxBytes: 32, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecPerBlock: 15, blocks: 1, maxBytes: 53, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecPerBlock: 20, blocks: 1, maxBytes: 78, align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecPerBlock: 26, blocks: 1, maxBytes: 106, align: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, ecPerBlock: 18, blocks: 2, maxBytes: 134, align: [6, 34] },
];

// Tabele Galois Field GF(256) cu polinomul primitiv x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGaloisTables() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function computeReedSolomon(dataBlock, ecCount) {
  const gen = buildGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);

  for (let i = 0; i < dataBlock.length; i++) {
    const factor = dataBlock[i] ^ rem[0];
    for (let j = 0; j < ecCount - 1; j++) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[ecCount - 1] = gfMul(gen[ecCount], factor);
  }

  return rem;
}

function encodeUtf8Bytes(text) {
  const input = String(text ?? "");
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(input);
  }
  // Fallback sigur în medii fără TextEncoder
  const out = [];
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      out.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return new Uint8Array(out);
}

function selectVersionSpec(byteLength) {
  for (const spec of VERSION_SPECS) {
    if (byteLength <= spec.maxBytes) {
      return spec;
    }
  }
  return VERSION_SPECS[VERSION_SPECS.length - 1];
}

function pushBits(bits, value, length) {
  for (let i = length - 1; i >= 0; i--) {
    bits.push((value >> i) & 1);
  }
}

function buildFinalCodewords(rawBytes, spec) {
  const bytes =
    rawBytes.length > spec.maxBytes
      ? rawBytes.slice(0, spec.maxBytes)
      : rawBytes;

  const totalDataBits = spec.dataCodewords * 8;
  const bits = [];

  // Indicator mod Byte (0100) + lungime pe 8 biți (valabil pentru Versiunile 1..9)
  pushBits(bits, 0b0100, 4);
  pushBits(bits, bytes.length, 8);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bits, bytes[i], 8);
  }

  // Terminator (până la 4 biți de 0)
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  pushBits(bits, 0, terminatorLen);

  // Aliniere la multiplu de 8 biți
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  // Conversie în codewords + padding alternativ 0xEC / 0x11
  const dataCodewords = new Uint8Array(spec.dataCodewords);
  let cwIndex = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | bits[i + b];
    }
    dataCodewords[cwIndex++] = val;
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (cwIndex < spec.dataCodewords) {
    dataCodewords[cwIndex++] = padBytes[padIdx % 2];
    padIdx++;
  }

  // Împărțire în blocuri + Reed-Solomon + interleaving conform ISO/IEC 18004
  const blockSize = Math.floor(spec.dataCodewords / spec.blocks);
  const dataBlocks = [];
  const ecBlocks = [];

  for (let b = 0; b < spec.blocks; b++) {
    const start = b * blockSize;
    const block = dataCodewords.slice(start, start + blockSize);
    dataBlocks.push(block);
    ecBlocks.push(computeReedSolomon(block, spec.ecPerBlock));
  }

  const finalCodewords = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      finalCodewords.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      finalCodewords.push(ecBlocks[b][i]);
    }
  }

  return finalCodewords;
}

// BCH(15, 5) pentru Format Information: Level L = 01, Mask = 0..7
function computeFormatBits(ecLevelBits, maskId) {
  const data = ((ecLevelBits & 0x3) << 3) | (maskId & 0x7);
  let rem = data << 10;
  const poly = 0x537; // x^10 + x^8 + x^5 + x^4 + x^2 + x + 1

  for (let bit = 14; bit >= 10; bit--) {
    if ((rem >> bit) & 1) {
      rem ^= poly << (bit - 10);
    }
  }

  return (((data << 10) | rem) ^ 0x5412) & 0x7fff;
}

function drawFinderWithSeparator(modules, isFunction, size, centerRow, centerCol) {
  for (let dr = -4; dr <= 4; dr++) {
    for (let dc = -4; dc <= 4; dc++) {
      const r = centerRow + dr;
      const c = centerCol + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      modules[r][c] = dist !== 2 && dist !== 4;
      isFunction[r][c] = true;
    }
  }
}

function drawAlignmentPattern(modules, isFunction, centerRow, centerCol) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = centerRow + dr;
      const c = centerCol + dc;
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      modules[r][c] = dist !== 1;
      isFunction[r][c] = true;
    }
  }
}

function writeFormatInfo(modules, isFunction, size, formatBits) {
  const getBit = (idx) => ((formatBits >> idx) & 1) === 1;

  // Copia 1: în jurul finder-ului stânga-sus
  for (let i = 0; i <= 5; i++) {
    modules[i][8] = getBit(i);
    isFunction[i][8] = true;
  }
  modules[7][8] = getBit(6);
  isFunction[7][8] = true;
  modules[8][8] = getBit(7);
  isFunction[8][8] = true;
  modules[8][7] = getBit(8);
  isFunction[8][7] = true;
  for (let i = 9; i <= 14; i++) {
    modules[8][14 - i] = getBit(i);
    isFunction[8][14 - i] = true;
  }

  // Copia 2: colțul dreapta-sus și stânga-jos
  for (let i = 0; i <= 7; i++) {
    modules[8][size - 1 - i] = getBit(i);
    isFunction[8][size - 1 - i] = true;
  }
  for (let i = 8; i <= 14; i++) {
    modules[size - 15 + i][8] = getBit(i);
    isFunction[size - 15 + i][8] = true;
  }
}

/**
 * Generează matricea pătrată a unui cod QR real (ISO/IEC 18004, Level L, Mask 0).
 * @param {string} text
 * @returns {{ size: number, modules: boolean[][] }}
 */
export function generateQrMatrix(text) {
  const rawBytes = encodeUtf8Bytes(text);
  const spec = selectVersionSpec(rawBytes.length);
  const { size, align } = spec;

  const modules = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunction = Array.from({ length: size }, () => Array(size).fill(false));

  // 1. Finder patterns (7×7) + separatoare de 1 modul în cele 3 colțuri
  drawFinderWithSeparator(modules, isFunction, size, 3, 3);
  drawFinderWithSeparator(modules, isFunction, size, 3, size - 4);
  drawFinderWithSeparator(modules, isFunction, size, size - 4, 3);

  // 2. Timing patterns (linia 6 și coloana 6)
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    modules[6][i] = dark;
    isFunction[6][i] = true;
    modules[i][6] = dark;
    isFunction[i][6] = true;
  }

  // 3. Alignment patterns (5×5, Versiunile 2..6)
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      const isTopLeft = i === 0 && j === 0;
      const isTopRight = i === 0 && j === align.length - 1;
      const isBottomLeft = i === align.length - 1 && j === 0;
      if (isTopLeft || isTopRight || isBottomLeft) continue;
      drawAlignmentPattern(modules, isFunction, align[i], align[j]);
    }
  }

  // 4. Modulul fix închis (Dark Module) la (4*V + 9, 8) = (size - 8, 8)
  modules[size - 8][8] = true;
  isFunction[size - 8][8] = true;

  // 5. Rezervare zone Format Information înainte de plasarea datelor
  const formatBits = computeFormatBits(0b01, 0); // ECC Level L (01), Mask 0 (000) => 0x77C4
  writeFormatInfo(modules, isFunction, size, formatBits);

  // 6. Plasare biți de date + Reed-Solomon în zig-zag de la dreapta-jos
  const codewords = buildFinalCodewords(rawBytes, spec);
  const dataBits = [];
  for (let i = 0; i < codewords.length; i++) {
    pushBits(dataBits, codewords[i], 8);
  }

  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) {
      right = 5; // Sare peste coloana de timing
    }
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (!isFunction[r][c]) {
          modules[r][c] = bitIdx < dataBits.length ? dataBits[bitIdx] === 1 : false;
          bitIdx++;
        }
      }
    }
    upward = !upward;
  }

  // 7. Aplicare Mask 0: (r + c) % 2 === 0 exclusiv pe modulele de date
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isFunction[r][c] && (r + c) % 2 === 0) {
        modules[r][c] = !modules[r][c];
      }
    }
  }

  return { size, modules };
}

/**
 * Generează un singur atribut compact SVG <path d="..." /> cu quiet zone de 4 module.
 * @param {string} text
 * @returns {{ size: number, path: string }}
 */
export function generateQrSvgPath(text) {
  const { size, modules } = generateQrMatrix(text);
  const parts = [];

  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (!modules[r][c]) {
        c++;
        continue;
      }
      const start = c;
      while (c < size && modules[r][c]) {
        c++;
      }
      const runLen = c - start;
      parts.push(`M${start + QUIET_ZONE} ${r + QUIET_ZONE}h${runLen}v1h-${runLen}z`);
    }
  }

  return {
    size: size + QUIET_ZONE * 2,
    path: parts.join(""),
  };
}
