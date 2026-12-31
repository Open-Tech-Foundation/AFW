import { Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuSeparator, MenuSub, MenuSubTrigger, MenuTrigger } from "@opentf/afw-ui";

export default function Rtl() {
  let pinned = $state(true);
  let last = $state("لا شيء بعد");
  return (
    <>
      <Menu>
        <MenuTrigger>إجراءات</MenuTrigger>
        <MenuContent>
          <MenuItem shortcut="F2" onSelect={() => { last = "إعادة التسمية"; }}>إعادة تسمية</MenuItem>
          <MenuCheckboxItem checked={pinned} onCheckedChange={(on) => { pinned = on; }}>تثبيت</MenuCheckboxItem>
          <MenuSub>
            <MenuSubTrigger>تصدير</MenuSubTrigger>
            <MenuContent>
              <MenuItem onSelect={() => { last = "ملف PDF"; }}>ملف PDF</MenuItem>
              <MenuItem onSelect={() => { last = "جدول بيانات"; }}>جدول بيانات</MenuItem>
            </MenuContent>
          </MenuSub>
          <MenuSeparator />
          <MenuItem tone="danger" onSelect={() => { last = "حذف"; }}>حذف</MenuItem>
        </MenuContent>
      </Menu>
      <span>الاختيار: {last}</span>
    </>
  );
}
