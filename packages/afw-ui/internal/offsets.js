// Where each row of a long list starts, when any row's size can change. A Fenwick tree:
// changing one size, a row's start, and the row at a position each take log(n) steps.

export class Offsets {
  constructor(sizes) {
    this.length = sizes.length;
    this.sizes = Float64Array.from(sizes);
    this.tree = new Float64Array(sizes.length + 1);
    for (let i = 1; i <= this.length; i++) {
      this.tree[i] += this.sizes[i - 1];
      const up = i + (i & -i);
      if (up <= this.length) this.tree[up] += this.tree[i];
    }
  }

  /** Returns whether it changed. */
  set(index, size) {
    const by = size - this.sizes[index];
    if (Math.abs(by) < 0.1) return false;
    this.sizes[index] = size;
    for (let i = index + 1; i <= this.length; i += i & -i) this.tree[i] += by;
    return true;
  }

  /** Where row `index` starts; `length` gives the total. */
  start(index) {
    let sum = 0;
    for (let i = Math.min(index, this.length); i > 0; i -= i & -i) sum += this.tree[i];
    return sum;
  }

  get total() {
    return this.start(this.length);
  }

  /** The row at `position`, within the list. */
  at(position) {
    let index = 0;
    let left = position;
    for (let bit = 1 << (31 - Math.clz32(this.length || 1)); bit; bit >>= 1) {
      const next = index + bit;
      if (next <= this.length && this.tree[next] <= left) {
        index = next;
        left -= this.tree[next];
      }
    }
    return Math.max(0, Math.min(this.length - 1, index));
  }
}
