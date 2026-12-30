import { NavBarLink, NavBarMenu, NavigationMenu, Text } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <NavigationMenu label="الأقسام">
      <NavBarMenu label="المكونات" columns={2} aside={<Text size="sm">جديد هنا؟ ابدأ بالأزرار.</Text>}>
        <NavBarLink href="/ui/button" description="إجراءات وروابط">الأزرار</NavBarLink>
        <NavBarLink href="/ui/dialog" description="نافذة فوق الصفحة">النوافذ</NavBarLink>
      </NavBarMenu>
      <NavBarLink href="/ui/icons">الأيقونات</NavBarLink>
    </NavigationMenu>
  );
}
