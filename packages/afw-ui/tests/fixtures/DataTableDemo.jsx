// Test fixtures for <DataTable>.
import { DataTable } from "../../components/DataTable.jsx";

const ROWS = [
  { id: 2, name: "b10", at: "2026-03-01", n: "30" },
  { id: 1, name: "B9", at: "2025-12-31", n: "4" },
  { id: 3, name: null, at: "", n: "x" },
];
const COLUMNS = [
  { key: "name", label: "Name", sortable: true },
  { key: "at", label: "Date", type: "date", sortable: true },
  { key: "n", label: "Count", type: "number", sortable: true },
  { key: "size", label: "Double", type: "number", align: "center", sortable: true, value: (row) => row.id * 2, cell: (row) => <b>x{row.id * 2}</b> },
  { key: "id", label: "Id" },
];

export function Own(props) {
  return <DataTable caption="Files" class="mine" rows={ROWS} columns={COLUMNS} selectable onSelectedChange={(keys) => props.log?.(keys)} />;
}

export function Controlled(props) {
  let sort = $state(null);
  return <DataTable caption="Files" rows={ROWS} columns={COLUMNS} sort={sort} onSortChange={(next) => { sort = next; props.log?.(next); }} />;
}

export function States() {
  let rows = $state([]);
  let loading = $state(true);
  return (
    <div>
      <button data-testid="arrive" onclick={() => { rows = ROWS; }}>Arrive</button>
      <button data-testid="fail" onclick={() => { loading = false; rows = null; }}>Empty</button>
      <DataTable caption="Files" rowKey={(row) => `k${row.id}`} rows={rows} loading={loading} loadingRows={3} columns={COLUMNS} labels={{ empty: "Nothing here", loading: "Wait" }} />
    </div>
  );
}

// Every width given (saved ones), one column that keeps its width.
export function Sized() {
  const columns = [{ key: "name", label: "Name", width: 120 }, { key: "at", label: "Date", width: 90, resizable: false }, { key: "id", label: "Id", width: 80 }];
  return <DataTable caption="Files" rows={ROWS} columns={columns} />;
}
