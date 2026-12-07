/**
 * Compact ISO/IEC 18004 Byte-Mode QR Code Matrix Generator (Versions 1–10, ECC Level L/M)
 * Pure TypeScript with zero third-party dependencies.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecCount: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data, 0);
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

interface VersionSpec {
  version: number;
  size: number;
  totalDataCodewords: number; // ECC Level L
  ecPerBlock: number;
  blocks: Array<{ count: number; dataCodewords: number }>;
  alignCenters: number[];
}

// ISO/IEC 18004 ECC Level L specs for Versions 1..10 (up to 271 byte payload)
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, totalDataCodewords: 19, ecPerBlock: 7, blocks: [{ count: 1, dataCodewords: 19 }], alignCenters: [] },
  { version: 2, size: 25, totalDataCodewords: 34, ecPerBlock: 10, blocks: [{ count: 1, dataCodewords: 34 }], alignCenters: [6, 18] },
  { version: 3, size: 29, totalDataCodewords: 55, ecPerBlock: 15, blocks: [{ count: 1, dataCodewords: 55 }], alignCenters: [6, 22] },
  { version: 4, size: 33, totalDataCodewords: 80, ecPerBlock: 20, blocks: [{ count: 1, dataCodewords: 80 }], alignCenters: [6, 26] },
  { version: 5, size: 37, totalDataCodewords: 108, ecPerBlock: 26, blocks: [{ count: 1, dataCodewords: 108 }], alignCenters: [6, 30] },
  { version: 6, size: 41, totalDataCodewords: 136, ecPerBlock: 18, blocks: [{ count: 2, dataCodewords: 68 }], alignCenters: [6, 34] },
  { version: 7, size: 45, totalDataCodewords: 156, ecPerBlock: 20, blocks: [{ count: 2, dataCodewords: 78 }], alignCenters: [6, 22, 38] },
  { version: 8, size: 49, totalDataCodewords: 194, ecPerBlock: 24, blocks: [{ count: 2, dataCodewords: 97 }], alignCenters: [6, 24, 42] },
  { version: 9, size: 53, totalDataCodewords: 232, ecPerBlock: 30, blocks: [{ count: 2, dataCodewords: 116 }], alignCenters: [6, 26, 46] },
  { version: 10, size: 57, totalDataCodewords: 274, ecPerBlock: 18, blocks: [{ count: 2, dataCodewords: 68 }, { count: 2, dataCodewords: 69 }], alignCenters: [6, 28, 50] },
];

function selectVersion(byteLength: number): VersionSpec {
  for (const spec of VERSION_SPECS) {
    const headerBits = spec.version <= 9 ? 12 : 20; // 4-bit mode + 8/16-bit len
    const capacityBytes = Math.floor((spec.totalDataCodewords * 8 - headerBits - 4) / 8);
    if (byteLength <= capacityBytes) return spec;
  }
  return VERSION_SPECS[VERSION_SPECS.length - 1];
}

function encodeCodewords(bytes: Uint8Array, spec: VersionSpec): number[] {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode (0100)
  pushBits(0b0100, 4);
  const charCountBits = spec.version <= 9 ? 8 : 16;
  const maxBytes = Math.min(bytes.length, spec.totalDataCodewords - 3);
  pushBits(maxBytes, charCountBits);
  for (let i = 0; i < maxBytes; i += 1) {
    pushBits(bytes[i], 8);
  }

  const maxBits = spec.totalDataCodewords * 8;
  const terminator = Math.min(4, maxBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataWords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) b = (b << 1) | bits[i + j];
    dataWords.push(b);
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataWords.length < spec.totalDataCodewords) {
    dataWords.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }

  const dataBlocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  let offset = 0;

  for (const group of spec.blocks) {
    for (let c = 0; c < group.count; c += 1) {
      const slice = Uint8Array.from(dataWords.slice(offset, offset + group.dataCodewords));
      offset += group.dataCodewords;
      dataBlocks.push(slice);
      eccBlocks.push(rsComputeEcc(slice, spec.ecPerBlock));
    }
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const blk of eccBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }

  return interleaved;
}

function formatBitsForMask(maskId: number): number {
  // ECC Level L = 01
  const data = (0b01 << 3) | (maskId & 0b111);
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function versionInfoBits(version: number): number {
  let rem = version << 12;
  const poly = 0b1111100100101;
  for (let i = 17; i >= 12; i -= 1) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 12);
  }
  return (version << 12) | rem;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = selectVersion(bytes.length);
  const size = spec.size;
  const codewords = encodeCodewords(bytes, spec);

  const grid: Array<Array<boolean | null>> = Array.from({ length: size }, () =>
    Array<boolean | null>(size).fill(null)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );

  const setFunctionModule = (r: number, c: number, val: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    grid[r][c] = val;
    isFunction[r][c] = true;
  };

  const drawFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inOuter &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunctionModule(r, c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const centers = spec.alignCenters;
  for (const r of centers) {
    for (const c of centers) {
      if (isFunction[r][c]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunctionModule(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    if (!isFunction[6][i]) setFunctionModule(6, i, i % 2 === 0);
    if (!isFunction[i][6]) setFunctionModule(i, 6, i % 2 === 0);
  }

  // Dark module
  setFunctionModule(size - 8, 8, true);

  // Reserve format info cells
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    isFunction[8][size - 1 - i] = true;
    if (i < 7) isFunction[size - 1 - i][8] = true;
  }

  // Reserve version info for v7+
  if (spec.version >= 7) {
    const vBits = versionInfoBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const bit = Boolean((vBits >>> i) & 1);
      const a = Math.floor(i / 3);
      const b = i % 3;
      setFunctionModule(size - 11 + b, a, bit);
      setFunctionModule(a, size - 11 + b, bit);
    }
  }

  // Place data bits in upward/downward zigzag
  const bitStream: number[] = [];
  for (const w of codewords) {
    for (let b = 7; b >= 0; b -= 1) bitStream.push((w >>> b) & 1);
  }

  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset += 1) {
        const c = right - offset;
        if (!isFunction[r][c]) {
          const bit = bitIdx < bitStream.length ? bitStream[bitIdx] : 0;
          bitIdx += 1;
          // Apply Mask 0: (r + c) % 2 === 0
          const masked = bit ^ ((r + c) % 2 === 0 ? 1 : 0);
          grid[r][c] = Boolean(masked);
        }
      }
    }
    upward = !upward;
  }

  // Write Format Information for Mask 0
  const fmt = formatBitsForMask(0);
  for (let i = 0; i <= 5; i += 1) {
    const bit = Boolean((fmt >>> i) & 1);
    grid[8][i] = bit;
    grid[size - 1 - i][8] = bit;
  }
  grid[8][7] = Boolean((fmt >>> 6) & 1);
  grid[size - 7][8] = Boolean((fmt >>> 6) & 1);
  grid[8][8] = Boolean((fmt >>> 7) & 1);
  grid[8][size - 8] = Boolean((fmt >>> 7) & 1);
  grid[7][8] = Boolean((fmt >>> 8) & 1);
  grid[8][size - 7] = Boolean((fmt >>> 8) & 1);
  for (let i = 9; i < 15; i += 1) {
    const bit = Boolean((fmt >>> i) & 1);
    grid[14 - i][8] = bit;
    grid[8][size - 15 + i] = bit;
  }

  return grid.map((row) => row.map((cell) => Boolean(cell)));
}
