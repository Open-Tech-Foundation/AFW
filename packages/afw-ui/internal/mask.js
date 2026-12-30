// Input masks: `9` a digit, `a` a letter, `*` either; anything else is written for the person.
// `\` before a character makes it a plain one: "\\9".

const TOKENS = { 9: /\p{Nd}/u, a: /\p{L}/u, "*": /[\p{L}\p{Nd}]/u };
const SOURCE = { 9: "\\d", a: "\\p{L}", "*": "[\\p{L}\\d]" };

/** The mask as slots: `{ char }` for a fixed character, `{ token, test }` for one to type. */
export function parseMask(mask) {
  const slots = [];
  const chars = [...String(mask)];
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] === "\\" && i + 1 < chars.length) slots.push({ char: chars[++i] });
    else if (TOKENS[chars[i]]) slots.push({ token: chars[i], test: TOKENS[chars[i]] });
    else slots.push({ char: chars[i] });
  }
  return slots;
}

/** What was typed, without the mask's own characters and without what doesn't fit. */
export function unmask(slots, text) {
  const chars = [...text];
  let at = 0;
  let raw = "";
  for (const [i, slot] of slots.entries()) {
    if (slot.char !== undefined) {
      if (chars[at] !== slot.char) continue;
      // A digit or letter of the mask's own may be one that was typed: with "+\\91 99999", a
      // number that starts with 9. It is the mask's only beside another of the mask's.
      const [before, after] = [slots[i - 1]?.char, slots[i + 1]?.char];
      const alone = before === undefined && after === undefined;
      if (!TOKENS["*"].test(slot.char) || alone || (before !== undefined && chars[at - 1] === before) || (before === undefined && chars[at + 1] === after)) at++;
      continue;
    }
    while (at < chars.length && !slot.test.test(chars[at])) at++;
    if (at >= chars.length) break;
    raw += chars[at++];
  }
  return raw;
}

/** `raw` with the mask's characters, up to the last one typed: an empty field stays empty. */
export function applyMask(slots, raw) {
  const chars = [...raw];
  let out = "";
  let waiting = "";
  for (const slot of slots) {
    if (!chars.length) break;
    if (slot.char !== undefined) waiting += slot.char;
    else {
      out += waiting + chars.shift();
      waiting = "";
    }
  }
  return out;
}

/** How many characters of the masked text hold the first `count` typed ones. */
export const caretAfter = (slots, raw, count) => (count <= 0 ? 0 : applyMask(slots, [...raw].slice(0, count).join("")).length);

export const slotCount = (slots) => slots.filter((s) => s.token).length;

/** For the input's `pattern`: only a complete value passes. Nothing else may be escaped: the
 *  browser ignores a pattern it can't read. */
export const maskPattern = (slots) => slots.map((s) => (s.token ? SOURCE[s.token] : s.char.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&"))).join("");
