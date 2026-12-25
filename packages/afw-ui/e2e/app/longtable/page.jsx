// A table of 10,000 rows, server-rendered at /longtable, and one that starts out loading.
import { Badge, DataTable } from "@opentf/afw-ui";

const NAMES = ["Ada", "Alan Mathison Turing of Maida Vale", "Grace", "Linus"];
const ROWS = Array.from({ length: 10000 }, (_, n) => ({ id: `R-${n}`, name: NAMES[n % 4], amount: (n * 7919) % 10007, note: "word ".repeat(1 + ((n * 7) % 23)) }));
const COLUMNS = [
  { key: "id", label: "Id", sortable: true },
  { key: "name", label: "Name", sortable: true },
  { key: "amount", label: "Amount", type: "number", sortable: true },
  { key: "note", label: "Note", width: 180 },
  { key: "state", label: "State", cell: (row) => <Badge>{row.amount % 2 ? "Odd" : "Even"}</Badge> },
];

export default function LongTablePage() {
  let rows = $state(ROWS);
  let selected = $state([]);
  let late = $state([]);
  let loading = $state(true);
  onMount(() => {
    window.prepend = (n) => (rows = [...Array.from({ length: n }, (_, i) => ({ id: `N-${i}`, name: "New", amount: -1, note: "new" })), ...rows]);
    window.keep = (n) => (rows = rows.slice(0, n));
    window.arrive = () => { late = ROWS; loading = false; };
    window.__afwReady = true;
  });
  return (
    <main style="padding: 16px; display: grid; gap: 16px">
      <h1>Long tables</h1>
      <p id="picked">{selected.length}</p>
      <DataTable id="long" caption="Records" rows={rows} columns={COLUMNS} virtual maxHeight={360} variant="striped" selectable selected={selected} onSelectedChange={(keys) => (selected = keys)} columnMenu />
      <button id="outside">Outside</button>
      <DataTable id="late" caption="Late" rows={late} columns={COLUMNS} loading={loading} virtual maxHeight={240} />
    </main>
  );
}
