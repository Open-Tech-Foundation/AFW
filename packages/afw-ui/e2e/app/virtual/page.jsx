// Long lists, server-rendered at /virtual: 10,000 rows of different heights, and one that loads more.
import { VirtualList } from "@opentf/afw-ui";

const WORDS = "Rows can have any height because they are measured once they show and only guessed before that".split(" ");
const row = (n) => ({ id: n, text: `Row ${n} ${WORDS.slice(0, (n * 7) % 17).join(" ")}`, lines: 1 + (n % 4) });
const ROWS = Array.from({ length: 10000 }, (_, n) => row(n));

export default function VirtualPage() {
  let rows = $state(ROWS);
  let shown = $state(undefined);
  let feed = $state(Array.from({ length: 40 }, (_, n) => row(n)));
  let loading = $state(false);
  let added = 0;
  onMount(() => {
    window.__asked = 0;
    window.prepend = (n) => { rows = [...Array.from({ length: n }, () => ({ id: `new${++added}`, text: `New ${added}`, lines: 2 })).reverse(), ...rows]; };
    window.grow = (i) => (rows = rows.map((r, n) => (n === i ? { ...r, lines: r.lines + 5 } : r)));
    window.show = (i) => (shown = i);
    window.keep = (n) => (rows = rows.slice(0, n));
    window.__afwReady = true;
  });
  const more = () => {
    window.__asked++;
    loading = true;
    setTimeout(() => {
      feed = [...feed, ...Array.from({ length: 20 }, (_, n) => row(feed.length + n))];
      loading = false;
    }, 250);
  };
  return (
    <main style="max-inline-size: 30rem">
      <h1>Long lists</h1>
      <VirtualList id="log" label="Log" items={rows} itemKey="id" height="300px" showIndex={shown} renderItem={(r) => (
        <div style={`padding: 4px 12px; min-block-size: ${r.lines * 20}px`}><button type="button" style="min-block-size: 24px">{r.text}</button></div>
      )} />
      <button id="outside">Outside</button>
      <VirtualList id="feed" label="Feed" items={feed} itemKey="id" height="240px" loading={loading} onEndReached={feed.length < 60 ? more : undefined} renderItem={(r) => <p style="margin: 8px 12px">{r.text}</p>} />
    </main>
  );
}
