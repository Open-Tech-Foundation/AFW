import { Badge, Button, DataTable, Pagination, Stack } from "@opentf/afw-ui";

const CUSTOMERS = ["Northwind Traders", "Acme", "Blue Yonder", "Contoso", "Zephyr"];
const STATUSES = ["Paid", "Overdue", "Draft"];
const TONES = { Paid: "success", Overdue: "danger", Draft: "neutral" };
const INVOICES = Array.from({ length: 23 }, (_, i) => ({
  id: `INV-${1042 + i}`,
  customer: CUSTOMERS[i % 5],
  amount: 90 + ((i * 613) % 4000),
  status: STATUSES[i % 3],
}));

const COLUMNS = [
  { key: "id", label: "Invoice", sortable: true },
  { key: "customer", label: "Customer", sortable: true },
  { key: "amount", label: "Amount", type: "number", sortable: true, cell: (row) => `$${row.amount.toLocaleString("en")}` },
  { key: "status", label: "Status", sortable: true, cell: (row) => <Badge tone={TONES[row.status]}>{row.status}</Badge> },
];

export default function Basic() {
  let rows = $state(INVOICES);
  let selected = $state([]);
  let sort = $state({ key: "id", direction: "ascending" });
  let page = $state(1);
  let size = $state(5);

  const sorted = $derived(rows.toSorted((a, b) => {
    const order = a[sort.key] < b[sort.key] ? -1 : a[sort.key] > b[sort.key] ? 1 : 0;
    return sort.direction === "ascending" ? order : -order;
  }));
  const shown = $derived(sorted.slice((page - 1) * size, page * size));

  const remove = (keys) => {
    rows = rows.filter((row) => !keys.includes(row.id));
    selected = [];
    page = 1;
  };
  return (
    <Stack>
      <DataTable
        caption="Invoices"
        rows={shown}
        columns={COLUMNS}
        sort={sort}
        onSortChange={(next) => { sort = next; page = 1; }}
        selectable
        selected={selected}
        onSelectedChange={(keys) => { selected = keys; }}
        actions={(keys) => <Button size="sm" variant="soft" tone="danger" onclick={() => { remove(keys); }}>Delete</Button>}
        columnMenu
      />
      <Pagination
        page={page}
        pageCount={Math.max(1, Math.ceil(rows.length / size))}
        onPageChange={(p) => { page = p; }}
        pageSize={size}
        pageSizes={[5, 10, 25]}
        onPageSizeChange={(nextSize, nextPage) => { size = nextSize; page = nextPage; }}
      />
    </Stack>
  );
}
