import { DataTable } from "@opentf/afw-ui";

const INVOICES = [
  { id: "1042", customer: "شركة الشمال", amount: 4200 },
  { id: "1041", customer: "مؤسسة الأفق", amount: 980 },
  { id: "1040", customer: "دار النسيج", amount: 12300 },
];

const COLUMNS = [
  { key: "id", label: "الفاتورة", sortable: true },
  { key: "customer", label: "العميل", sortable: true },
  { key: "amount", label: "المبلغ", type: "number", sortable: true },
];

const LABELS = {
  selected: (count) => `المحدد: ${count}`,
  clear: "مسح",
  selectAll: "تحديد كل الصفوف",
  selectRow: (name) => `تحديد ${name}`,
  sorted: (column, direction) => `مرتب حسب ${column}، ${direction === "ascending" ? "تصاعديًا" : "تنازليًا"}`,
  resize: (column) => `تغيير عرض ${column}`,
  width: (pixels) => `${pixels} بكسل`,
  narrower: "تضييق",
  wider: "توسيع",
};

export default function Rtl() {
  return (
    <DataTable
      caption="الفواتير"
      rows={INVOICES}
      columns={COLUMNS}
      rowKey="id"
      defaultSort={{ key: "customer", direction: "ascending" }}
      selectable
      resizable
      labels={LABELS}
    />
  );
}
