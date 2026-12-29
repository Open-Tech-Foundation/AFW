import { Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@opentf/afw-ui";

export default function Rtl() {
  let pinned = $state(true);
  return (
    <Menu>
      <MenuTrigger>إجراءات</MenuTrigger>
      <MenuContent>
        <MenuItem>إعادة تسمية</MenuItem>
        <MenuCheckboxItem checked={pinned} onCheckedChange={(on) => { pinned = on; }}>تثبيت</MenuCheckboxItem>
        <MenuSeparator />
        <MenuItem tone="danger">حذف</MenuItem>
      </MenuContent>
    </Menu>
  );
}
