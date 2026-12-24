import { Badge, Button, DataTable, EmptyState, Pagination } from "@opentf/afw-ui";

const ROWS = [
  { id: "INV-10", customer: "Zoë", amount: 1200, status: "Paid" },
  { id: "INV-9", customer: "adam", amount: 90, status: "Overdue" },
  { id: "INV-2", customer: "Émile", amount: null, status: "Paid" },
  { id: "INV-1", customer: "Bea", amount: 300, status: "Draft" },
];
const COLUMNS = [
  { key: "id", label: "Invoice", sortable: true },
  { key: "customer", label: "Customer", sortable: true },
  { key: "amount", label: "Amount", type: "number", sortable: true, cell: (row) => (row.amount === null ? "–" : `$${row.amount.toLocaleString("en")}`) },
  { key: "due", label: "Due", type: "date", value: () => "2026-12-30" },
  { key: "status", label: "Status", cell: (row) => <Badge tone={row.status === "Overdue" ? "danger" : "success"}>{row.status}</Badge> },
  { key: "action", label: "Action", cell: (row) => <Button size="sm" data-open={row.id}>Open</Button> },
];
const byKey = ({ key, direction }) => [...ROWS].sort((a, b) => (direction === "ascending" ? 1 : -1) * (a[key] > b[key] ? 1 : -1));

// A table that sorts itself (sorted by amount on the server), one the page sorts, and the
// empty and loading states.
export default function DataPage() {
  let selected = $state(["INV-9", "OTHER-PAGE"]);
  let retried = $state(false);
  let sort = $state({ key: "id", direction: "ascending" });
  let rows = $state(byKey({ key: "id", direction: "ascending" }));
  const reorder = (next) => {
    sort = next;
    setTimeout(() => (rows = byKey(next)), 50); // as from a server
  };
  onMount(() => (window.__afwDataReady = true));
  return (
    <main style="padding: 24px; display: grid; gap: 24px">
      <h1>Data tables</h1>
      <p id="picked" style="min-height: 1.5em">{selected.join(" ")}</p>
      <DataTable id="own" caption="Invoices" rows={ROWS} columns={COLUMNS} defaultSort={{ key: "amount", direction: "descending" }} maxHeight={220} selectable selected={selected} onSelectedChange={(keys) => (selected = keys)} actions={(keys) => <Button size="sm" id="remove" onclick={() => (selected = [])}>Remove {keys.length}</Button>} columnMenu onColumnResize={(key, width) => (window.__resized = `${key} ${width}`)} />
      <DataTable id="server" caption="From the server" rows={rows} columns={COLUMNS.slice(0, 2)} resizable={false} sort={sort} onSortChange={reorder} />
      <DataTable id="none" caption="No invoices" columns={COLUMNS} rows={[]} selectable empty={<EmptyState title="No invoices yet" description="They show up here." />} />
      <DataTable id="broken" caption="Broken" columns={COLUMNS} rows={[]} error="Couldn't load invoices." loading={retried} loadingRows={1} onRetry={() => (retried = true)} />
      <Pagination id="sizes" page={2} pageCount={9} pageSize={25} />
      <DataTable id="loading" caption="Loading invoices" columns={COLUMNS} rows={[]} loading loadingRows={2} />
      <DataTable id="plain" caption="No handlers" columns={COLUMNS} rows={ROWS} />
    </main>
  );
}
