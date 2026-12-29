import { Badge, Table } from "@opentf/afw-ui";

const INVOICES = [
  { id: "1042", customer: "شركة الشمال", status: "مدفوعة", tone: "success", amount: "4,200 ر.س" },
  { id: "1041", customer: "مؤسسة الأفق", status: "تستحق قريبًا", tone: "warning", amount: "980 ر.س" },
  { id: "1040", customer: "دار النسيج", status: "متأخرة", tone: "danger", amount: "12,300 ر.س" },
];

export default function Rtl() {
  return (
    <Table caption="الفواتير">
      <thead>
        <tr><th scope="col">الفاتورة</th><th scope="col">العميل</th><th scope="col">الحالة</th><th scope="col" data-align="end">المبلغ</th></tr>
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
