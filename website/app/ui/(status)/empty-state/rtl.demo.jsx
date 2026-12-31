import { Button, EmptyState, IconButton, List, ListItem } from "@opentf/afw-ui";

export default function Rtl() {
  let invoices = $state([]);
  return invoices.length ? (
    <List label="الفواتير" variant="outlined">
      {invoices.map((n) => (
        <ListItem key={n} title={`فاتورة ${n}`} description="مسودة" actions={<IconButton size="sm" variant="ghost" label={`حذف الفاتورة ${n}`} onclick={() => { invoices = invoices.filter((x) => x !== n); }}>×</IconButton>} />
      ))}
    </List>
  ) : (
    <EmptyState title="لا توجد فواتير بعد" description="تظهر هنا الفواتير التي ترسلها إلى العملاء.">
      <Button variant="filled" onclick={() => { invoices = [1042]; }}>إنشاء فاتورة</Button>
    </EmptyState>
  );
}
