import { Button, NavBar, NavBarActions, NavBarBrand, NavBarLink, NavBarLinks, NavBarMenu } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <NavBar>
      <NavBarBrand href="/ui">الشمال</NavBarBrand>
      <NavBarLinks label="مثال" menuLabel="القائمة">
        <NavBarMenu label="المكونات">
          <NavBarLink href="/ui/button" description="الإجراءات والروابط">زر</NavBarLink>
          <NavBarLink href="/ui/data-table" description="صفوف يمكن ترتيبها وتحديدها">جدول البيانات</NavBarLink>
        </NavBarMenu>
        <NavBarLink href="/ui/nav-bar">شريط التنقل</NavBarLink>
        <NavBarLink href="/ui/icons">الأيقونات</NavBarLink>
      </NavBarLinks>
      <NavBarActions><Button size="sm" variant="filled">إنشاء حساب</Button></NavBarActions>
    </NavBar>
  );
}
