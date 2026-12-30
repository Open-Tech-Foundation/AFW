import { Menu, Menubar, MenuContent, MenuItem, MenuSub, MenuSubTrigger, MenuTrigger } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Menubar label="المستند">
      <Menu>
        <MenuTrigger>ملف</MenuTrigger>
        <MenuContent>
          <MenuItem shortcut="Ctrl+N">جديد</MenuItem>
          <MenuSub>
            <MenuSubTrigger>تصدير</MenuSubTrigger>
            <MenuContent><MenuItem>ملف PDF</MenuItem><MenuItem>صفحة ويب</MenuItem></MenuContent>
          </MenuSub>
        </MenuContent>
      </Menu>
      <Menu>
        <MenuTrigger>تحرير</MenuTrigger>
        <MenuContent><MenuItem>تراجع</MenuItem><MenuItem>إعادة</MenuItem></MenuContent>
      </Menu>
      <Menu>
        <MenuTrigger>عرض</MenuTrigger>
        <MenuContent><MenuItem>ملء الشاشة</MenuItem></MenuContent>
      </Menu>
    </Menubar>
  );
}
