import { Menu, Menubar, MenuContent, MenuItem, MenuSub, MenuSubTrigger, MenuTrigger } from "@opentf/afw-ui";

export default function Rtl() {
  let last = $state("لا شيء بعد");
  return (
    <>
      <Menubar label="المستند">
        <Menu>
          <MenuTrigger>ملف</MenuTrigger>
          <MenuContent>
            <MenuItem shortcut="Ctrl+N" onSelect={() => { last = "جديد"; }}>جديد</MenuItem>
            <MenuSub>
              <MenuSubTrigger>تصدير</MenuSubTrigger>
              <MenuContent>
                <MenuItem onSelect={() => { last = "ملف PDF"; }}>ملف PDF</MenuItem>
                <MenuItem onSelect={() => { last = "صفحة ويب"; }}>صفحة ويب</MenuItem>
              </MenuContent>
            </MenuSub>
          </MenuContent>
        </Menu>
        <Menu>
          <MenuTrigger>تحرير</MenuTrigger>
          <MenuContent>
            <MenuItem onSelect={() => { last = "تراجع"; }}>تراجع</MenuItem>
            <MenuItem onSelect={() => { last = "إعادة"; }}>إعادة</MenuItem>
          </MenuContent>
        </Menu>
        <Menu>
          <MenuTrigger>عرض</MenuTrigger>
          <MenuContent><MenuItem onSelect={() => { last = "ملء الشاشة"; }}>ملء الشاشة</MenuItem></MenuContent>
        </Menu>
      </Menubar>
      <span>الاختيار: {last}</span>
    </>
  );
}
