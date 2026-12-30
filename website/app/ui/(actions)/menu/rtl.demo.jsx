import { Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuSeparator, MenuSub, MenuSubTrigger, MenuTrigger } from "@opentf/afw-ui";

export default function Rtl() {
  let pinned = $state(true);
  return (
    <Menu>
      <MenuTrigger>إجراءات</MenuTrigger>
      <MenuContent>
        <MenuItem shortcut="F2">إعادة تسمية</MenuItem>
        <MenuCheckboxItem checked={pinned} onCheckedChange={(on) => { pinned = on; }}>تثبيت</MenuCheckboxItem>
        <MenuSub>
          <MenuSubTrigger>تصدير</MenuSubTrigger>
          <MenuContent>
            <MenuItem>ملف PDF</MenuItem>
            <MenuItem>جدول بيانات</MenuItem>
          </MenuContent>
        </MenuSub>
        <MenuSeparator />
        <MenuItem tone="danger">حذف</MenuItem>
      </MenuContent>
    </Menu>
  );
}
