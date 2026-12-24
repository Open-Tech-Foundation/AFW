import { DataTable } from "@opentf/afw-ui";

const FILES = [
  { id: 1, name: "report.pdf", size: 2_400_000, changed: "2026-12-20" },
  { id: 2, name: "logo.svg", size: 4_100, changed: "2026-11-02" },
  { id: 3, name: "photos.zip", size: 88_000_000, changed: "2026-12-23" },
];
const COLUMNS = [
  { key: "name", label: "Name", sortable: true },
  { key: "size", label: "Size", type: "number", sortable: true, cell: (row) => `${(row.size / 1000).toLocaleString("en")} KB` },
  { key: "changed", label: "Changed", type: "date", sortable: true },
];

export default function Sorting() {
  return <DataTable caption="Files" rows={FILES} columns={COLUMNS} defaultSort={{ key: "size", direction: "descending" }} />;
}
