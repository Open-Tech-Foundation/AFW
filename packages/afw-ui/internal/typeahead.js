// Typeahead for a list of items: typing the start of an item's label finds it.
//
// Letters typed within half a second build up a word ("re" finds "Rename", not "Archive");
// the same letter again steps through the items that start with it. Space is left alone: it
// activates the focused item.

const RESET = 500;

const label = (item) => item.textContent.replace(/\s+/g, " ").trim().toLocaleLowerCase();

/** A `(event, items, current) => item | null` that remembers what was just typed. */
export function typeahead() {
  let typed = "";
  let last = 0;
  return (event, items, current = null) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return null;
    if ([...event.key].length !== 1 || event.key === " ") return null;
    if (event.timeStamp - last > RESET) typed = "";
    last = event.timeStamp;
    typed += event.key.toLocaleLowerCase();

    const letters = [...typed];
    const repeated = letters.every((l) => l === letters[0]);
    const word = repeated ? letters[0] : typed;
    // One letter looks past the current item, a longer word may still be the current one.
    const from = items.indexOf(current) + (repeated ? 1 : 0);
    const order = [...items.slice(Math.max(from, 0)), ...items.slice(0, Math.max(from, 0))];
    return order.find((item) => label(item).startsWith(word)) ?? null;
  };
}
