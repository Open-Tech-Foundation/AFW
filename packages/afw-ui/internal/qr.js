// A QR code encoder (ISO/IEC 18004, model 2), for text in UTF-8 bytes. `qrMatrix(text, level)`
// gives rows of booleans, true for a dark module, in the smallest version that holds it.

const LEVELS = { L: { row: 0, bits: 1 }, M: { row: 1, bits: 0 }, Q: { row: 2, bits: 3 }, H: { row: 3, bits: 2 } };
// By level, then version 1–40: error correction codewords in a block, and the blocks.
const ECC = [
  [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
];
const BLOCKS = [
  [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
];

/** Modules for data and error correction in a version, in bits. */
function rawBits(version) {
  let bits = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    bits -= (25 * align - 10) * align - 55;
    if (version >= 7) bits -= 36;
  }
  return bits;
}
const dataBytes = (version, row) => Math.floor(rawBits(version) / 8) - ECC[row][version - 1] * BLOCKS[row][version - 1];

// Reed–Solomon over GF(2^8) mod 0x11d.
function multiply(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) z = (z << 1) ^ ((z >>> 7) * 0x11d) ^ (((y >>> i) & 1) * x);
  return z;
}
function divisor(degree) {
  const out = Array(degree).fill(0);
  out[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) out[j] = multiply(out[j], root) ^ (out[j + 1] ?? 0);
    root = multiply(root, 2);
  }
  return out;
}
function remainder(data, by) {
  const out = by.map(() => 0);
  for (const byte of data) {
    const factor = byte ^ out.shift();
    out.push(0);
    by.forEach((c, i) => (out[i] ^= multiply(c, factor)));
  }
  return out;
}

function codewords(bytes, version, row) {
  const room = dataBytes(version, row) * 8;
  const bits = [];
  const put = (value, count) => {
    for (let i = count - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(4, 4); // byte mode
  put(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, room - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < room; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(Number.parseInt(bits.slice(i, i + 8).join(""), 2));

  // Split into blocks, the later ones a byte longer, and interleave them.
  const count = BLOCKS[row][version - 1];
  const eccLength = ECC[row][version - 1];
  const total = Math.floor(rawBits(version) / 8);
  const short = count - (total % count);
  const shortLength = Math.floor(total / count) - eccLength;
  const by = divisor(eccLength);
  const blocks = [];
  for (let i = 0, at = 0; i < count; i++) {
    const part = data.slice(at, (at += shortLength + (i < short ? 0 : 1)));
    blocks.push({ part, ecc: remainder(part, by) });
  }
  const out = [];
  for (let i = 0; i <= shortLength; i++) for (const { part } of blocks) if (i < part.length) out.push(part[i]);
  for (let i = 0; i < eccLength; i++) for (const { ecc } of blocks) out.push(ecc[i]);
  return out;
}

function alignments(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  const at = [6];
  for (let pos = version * 4 + 10; at.length < count; pos -= step) at.splice(1, 0, pos);
  return at;
}

const MASKS = [
  (x, y) => (x + y) % 2,
  (x, y) => y % 2,
  (x) => x % 3,
  (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => ((x * y) % 2) + ((x * y) % 3),
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
];

const FINDER = ["10111010000", "00001011101"];
/** How hard a pattern is to scan; the mask with the least is used. */
function penalty(grid) {
  const size = grid.length;
  let score = 0;
  let dark = 0;
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]))];
  for (const line of lines) {
    const text = line.map(Number).join("");
    for (const run of text.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    for (let i = 0; i + 11 <= size; i++) if (FINDER.includes(text.slice(i, i + 11))) score += 40;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (grid[y][x]) dark++;
      if (x && y && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y - 1][x - 1]) score += 3;
    }
  }
  return score + Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10;
}

/** Check bits after `value`, for the format (10, 0x537) and version (12, 0x1f25) fields. */
function withCheck(value, count, poly) {
  let rem = value;
  for (let i = 0; i < count; i++) rem = (rem << 1) ^ ((rem >>> (count - 1)) * poly);
  return (value << count) | rem;
}

/** The code for `text`, or `null` when it is too long for one. */
export function qrMatrix(text, level = "M") {
  const { row, bits: levelBits } = LEVELS[level] ?? LEVELS.M;
  const bytes = new TextEncoder().encode(String(text));
  let version = 1;
  while (version <= 40 && 4 + (version < 10 ? 8 : 16) + bytes.length * 8 > dataBytes(version, row) * 8) version++;
  if (version > 40) return null;

  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (x, y, dark) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    grid[y][x] = Boolean(dark);
    fixed[y][x] = true;
  };

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) set(cx + x, cy + y, ![2, 4].includes(Math.max(Math.abs(x), Math.abs(y))));
  }
  const spots = alignments(version);
  const last = spots.length - 1;
  spots.forEach((cx, i) =>
    spots.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; // a finder is there
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    }),
  );
  if (version >= 7) {
    const field = withCheck(version, 12, 0x1f25);
    for (let i = 0; i < 18; i++) {
      const [a, b] = [size - 11 + (i % 3), Math.floor(i / 3)];
      set(a, b, (field >>> i) & 1);
      set(b, a, (field >>> i) & 1);
    }
  }
  const format = (mask) => {
    const field = withCheck((levelBits << 3) | mask, 10, 0x537) ^ 0x5412;
    const bit = (i) => (field >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  format(0); // takes its place before the data

  const words = codewords(bytes, version, row);
  let at = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // the timing column
    const up = ((right + 1) & 2) === 0;
    for (let v = 0; v < size; v++) {
      for (const x of [right, right - 1]) {
        const y = up ? size - 1 - v : v;
        if (fixed[y][x] || at >= words.length * 8) continue;
        grid[y][x] = Boolean((words[at >>> 3] >>> (7 - (at & 7))) & 1);
        at++;
      }
    }
  }

  const flip = (mask) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y) === 0) grid[y][x] = !grid[y][x];
  };
  let best = 0;
  let least = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    flip(mask);
    format(mask);
    const score = penalty(grid);
    if (score < least) [best, least] = [mask, score];
    flip(mask); // twice is not at all
  }
  flip(best);
  format(best);
  return grid;
}

/**
 * How many modules wide the hole for a picture is: about a quarter of the side, so 6% or 7% of
 * the code. Odd, as the side is, so its edges are between modules.
 */
export const logoSide = (side) => Math.round(side * 0.26) | 1;

/** An SVG path of the dark modules, `quiet` modules in from the edge, with a hole of `hole` in the middle. */
export function qrPath(grid, quiet = 4, hole = 0) {
  const from = (grid.length - hole) / 2;
  const inside = (n) => n >= from && n < from + hole;
  const dark = (x, y) => Boolean(grid[y][x]) && !(hole && inside(x) && inside(y));
  let d = "";
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!dark(x, y)) continue;
      let run = 1;
      while (dark(x + run, y)) run++;
      d += `M${x + quiet} ${y + quiet}h${run}v1h-${run}z`;
      x += run;
    }
  });
  return d;
}
