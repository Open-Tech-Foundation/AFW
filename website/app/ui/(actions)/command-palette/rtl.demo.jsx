import { Button, CommandPalette } from "@opentf/afw-ui";

export default function Rtl() {
  let open = $state(false);
  return (
    <>
      <Button onclick={() => { open = true; }}>ابحث عن أمر</Button>
      <CommandPalette
        open={open}
        onOpenChange={(o) => { open = o; }}
        hotkey={false}
        label="الأوامر"
        placeholder="ابحث عن أمر"
        emptyText="لا توجد نتائج"
        resultsText={(count) => `النتائج: ${count}`}
        options={[
          { value: "new", label: "ملف جديد", description: "في هذا المجلد", group: "ملف", shortcut: "Ctrl+N" },
          { value: "save", label: "حفظ", group: "ملف", shortcut: "Ctrl+S" },
          { value: "button", label: "الأزرار", group: "الانتقال إلى", href: "/ui/button" },
        ]}
      />
    </>
  );
}
