import { Badge, DataTable } from "@opentf/afw-ui";

const NAMES = ["Northwind", "Contoso", "Fabrikam", "Tailspin"];
const ORDERS = Array.from({ length: 5000 }, (_, i) => ({
  id: `ORD-${i + 1}`,
  customer: NAMES[(i * 3) % 4],
  total: (i * 7919) % 5000,
  paid: i % 3 > 0,
}));

export default function Virtual() {
  return (
    <DataTable
      caption="Orders"
      virtual
      maxHeight="18rem"
      selectable
      rows={ORDERS}
      columns={[
        { key: "id", label: "Order", sortable: true },
        { key: "customer", label: "Customer", sortable: true },
        { key: "total", label: "Total", type: "number", sortable: true, cell: (o) => `$${o.total.toLocaleString("en")}` },
        { key: "paid", label: "Status", cell: (o) => <Badge tone={o.paid ? "success" : "warning"}>{o.paid ? "Paid" : "Due"}</Badge> },
      ]}
    />
  );
}
