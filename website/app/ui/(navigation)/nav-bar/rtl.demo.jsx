import { Button, NavBar, NavBarActions, NavBarBrand, NavBarLink, NavBarLinks, NavBarMenu } from "@opentf/afw-ui";

const Logo = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <circle cx="12" cy="12" r="12" fill="#0d9668" />
    <path d="M12 4l4.5 14L12 15l-4.5 3z" fill="white" />
  </svg>
);

export default function Rtl() {
  return (
    <NavBar>
      <NavBarBrand href="/ui"><Logo /> الشمال</NavBarBrand>
      <NavBarLinks label="مثال" menuLabel="القائمة">
        <NavBarMenu label="المكونات">
          <NavBarLink href="/ui/button" description="الإجراءات والروابط">زر</NavBarLink>
          <NavBarLink href="/ui/data-table" description="صفوف يمكن ترتيبها وتحديدها">جدول البيانات</NavBarLink>
        </NavBarMenu>
        <NavBarLink href="/ui/nav-bar">شريط التنقل</NavBarLink>
        <NavBarLink href="/ui/icons">الأيقونات</NavBarLink>
      </NavBarLinks>
      <NavBarActions><Button size="sm" variant="filled" href="/ui/installation">إنشاء حساب</Button></NavBarActions>
    </NavBar>
  );
}
