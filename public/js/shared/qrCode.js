/**
 * Zero-dependency pure-JS QR Code generator (ISO/IEC 18004).
 * Supports Byte mode (UTF-8), ECC Level L, Versions 1–6, Mask 0.
 */

const VERSION_SPECS = [
  { version: 1, size: 21, totalData: 19, ecPerBlock: 7, blocks: 1, align: [] },
  { version: 2, size: 25, totalData: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
  { version: 3, size: 29, totalData: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
  { version: 4, size: 33, totalData: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
  { version: 5, size: 37, totalData: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
  { version: 6, size: 41, totalData: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
];

// Format info bits (MSB..LSB, 15 bits) for ECC Level L (01) + Mask 0 (000)
const FORMAT_BITS_L_M0 = '111011111000100';

// GF(256) lookup tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_EXP[i + 255] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(data.length + ecLen);
  rem.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = rem[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        rem[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return rem.slice(data.length);
}

function encodeUtf8(str) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const utf8 = unescape(encodeURIComponent(str));
  const out = new Uint8Array(utf8.length);
  for (let i = 0; i < utf8.length; i++) out[i] = utf8.charCodeAt(i);
  return out;
}

function selectVersion(byteLen) {
  // Overhead in Byte mode (V1-V9): 4-bit mode + 8-bit count = 12 bits (2 bytes min with 4-bit terminator)
  for (const spec of VERSION_SPECS) {
    const maxBytes = spec.totalData - 2;
    if (byteLen <= maxBytes) return spec;
  }
  throw new Error(`QR payload too large (${byteLen} bytes); max supported is 134 bytes (Version 6 Level L).`);
}

function buildCodewords(bytes, spec) {
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode: Byte (0100), Count: 8 bits (Versions 1-6)
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const totalDataBits = spec.totalData * 8;
  const termLen = Math.min(4, totalDataBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataCw.push(byte);
  }

  let padToggle = 0;
  while (dataCw.length < spec.totalData) {
    dataCw.push(padToggle === 0 ? 0xec : 0x11);
    padToggle ^= 1;
  }

  const blockLen = Math.floor(spec.totalData / spec.blocks);
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < spec.blocks; b++) {
    const block = Uint8Array.from(dataCw.slice(b * blockLen, (b + 1) * blockLen));
    dataBlocks.push(block);
    ecBlocks.push(rsComputeEcc(block, spec.ecPerBlock));
  }

  const interleaved = [];
  for (let i = 0; i < blockLen; i++) {
    for (let b = 0; b < spec.blocks; b++) interleaved.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) interleaved.push(ecBlocks[b][i]);
  }

  const streamBits = [];
  for (const cw of interleaved) {
    for (let i = 7; i >= 0; i--) streamBits.push((cw >> i) & 1);
  }
  return streamBits;
}

function drawFinderAndSeparator(matrix, isFunc, top, left) {
  const n = matrix.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = top + dr;
      const c = left + dc;
      if (r < 0 || r >= n || c < 0 || c >= n) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const onRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      matrix[r][c] = inOuter && (onRing || inCenter);
      isFunc[r][c] = true;
    }
  }
}

function drawAlignment(matrix, isFunc, ar, ac) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = ar + dr;
      const c = ac + dc;
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      matrix[r][c] = dist === 2 || dist === 0;
      isFunc[r][c] = true;
    }
  }
}

function placeFormatInfo(matrix, isFunc) {
  const n = matrix.length;
  const setFmt = (r, c, idx) => {
    matrix[r][c] = FORMAT_BITS_L_M0[idx] === '1';
    isFunc[r][c] = true;
  };

  // Copy 1: top-left finder perimeter (MSB idx 0 -> LSB idx 14)
  const topLeftCoords = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (let i = 0; i < 15; i++) {
    setFmt(topLeftCoords[i][0], topLeftCoords[i][1], i);
  }

  // Copy 2: bottom-left & top-right perimeters (MSB idx 0 -> LSB idx 14)
  for (let i = 0; i < 7; i++) {
    setFmt(n - 1 - i, 8, i);
  }
  for (let i = 0; i < 8; i++) {
    setFmt(8, n - 8 + i, 7 + i);
  }
}

/**
 * Generates a QR Code boolean matrix (true = dark module) for the given text.
 * Uses UTF-8 Byte mode, ECC Level L, Version 1–6, Mask 0.
 * @param {string} text
 * @returns {boolean[][]}
 */
export function generateQrMatrix(text) {
  const bytes = encodeUtf8(String(text ?? ''));
  const spec = selectVersion(bytes.length);
  const n = spec.size;

  const matrix = Array.from({ length: n }, () => new Array(n).fill(false));
  const isFunc = Array.from({ length: n }, () => new Array(n).fill(false));

  // 1. Finder patterns + separators
  drawFinderAndSeparator(matrix, isFunc, 0, 0);
  drawFinderAndSeparator(matrix, isFunc, 0, n - 7);
  drawFinderAndSeparator(matrix, isFunc, n - 7, 0);

  // 2. Alignment patterns (versions >= 2)
  for (const ar of spec.align) {
    for (const ac of spec.align) {
      if (isFunc[ar][ac]) continue;
      drawAlignment(matrix, isFunc, ar, ac);
    }
  }

  // 3. Timing patterns
  for (let i = 8; i < n - 8; i++) {
    const dark = i % 2 === 0;
    if (!isFunc[6][i]) {
      matrix[6][i] = dark;
      isFunc[6][i] = true;
    }
    if (!isFunc[i][6]) {
      matrix[i][6] = dark;
      isFunc[i][6] = true;
    }
  }

  // 4. Dark module
  matrix[n - 8][8] = true;
  isFunc[n - 8][8] = true;

  // 5. Format info (ECC L + Mask 0)
  placeFormatInfo(matrix, isFunc);

  // 6. Data + ECC placement in zigzag with Mask 0: (r + c) % 2 === 0
  const streamBits = buildCodewords(bytes, spec);
  let bitIdx = 0;
  let upward = true;

  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const c = right - offset;
        if (isFunc[r][c]) continue;
        const bit = bitIdx < streamBits.length ? streamBits[bitIdx++] : 0;
        const maskBit = (r + c) % 2 === 0 ? 1 : 0;
        matrix[r][c] = (bit ^ maskBit) === 1;
      }
    }
    upward = !upward;
  }

  return matrix;
}

/**
 * Renders a QR Code as a compact, crisp SVG string using a single path.
 * @param {string} text
 * @param {{ size?: number, fg?: string, bg?: string, quietZone?: number }} [options]
 * @returns {string}
 */
export function renderQrSvg(
  text,
  { size = 220, fg = '#0b0f19', bg = '#ffffff', quietZone = 4 } = {}
) {
  const matrix = generateQrMatrix(text);
  const n = matrix.length;
  const total = n + quietZone * 2;
  const paths = [];

  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!matrix[r][c]) {
        c++;
        continue;
      }
      let run = 1;
      while (c + run < n && matrix[r][c + run]) run++;
      paths.push(`M${c + quietZone} ${r + quietZone}h${run}v1h-${run}z`);
      c += run;
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
    `width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="QR Code">` +
    `<rect width="${total}" height="${total}" fill="${bg}"/>` +
    `<path fill="${fg}" d="${paths.join('')}"/>` +
    `</svg>`
  );
}
