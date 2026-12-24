import { Badge, Table } from "@opentf/afw-ui";

const INVOICES = [
  { id: "INV-1042", customer: "Northwind Traders", status: "Paid", tone: "success", amount: "$4,200.00" },
  { id: "INV-1041", customer: "Blue Yonder", status: "Due soon", tone: "warning", amount: "$980.50" },
  { id: "INV-1040", customer: "Fabrikam", status: "Overdue", tone: "danger", amount: "$12,300.00" },
];

export default function Basic() {
  return (
    <Table caption="Invoices">
      <thead>
        <tr><th scope="col">Invoice</th><th scope="col">Customer</th><th scope="col">Status</th><th scope="col" data-align="end">Amount</th></tr>
      </thead>
      <tbody>
        {INVOICES.map((row) => (
          <tr key={row.id}>
            <th scope="row">{row.id}</th>
            <td>{row.customer}</td>
            <td><Badge tone={row.tone}>{row.status}</Badge></td>
            <td data-align="end">{row.amount}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
