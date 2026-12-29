import { SideNav, SideNavGroup, SideNavItem, SideNavSection } from "@opentf/afw-ui";

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Rtl() {
  return (
    <SideNav label="مثال">
      <SideNavItem href="/ui" exact icon={<Icon d="M2 7.5 8 2l6 5.5V14H2V7.5Z" />}>كل المكونات</SideNavItem>
      <SideNavItem href="/ui/app-shell" icon={<Icon d="M2 3h12v10H2V3ZM10 3v10" />} badge="جديد">هيكل التطبيق</SideNavItem>
      <SideNavSection title="المزيد">
        <SideNavGroup label="التنقل" icon={<Icon d="M3 4h10M3 8h10M7 12h6" />}>
          <SideNavItem href="/ui/tabs">علامات التبويب</SideNavItem>
          <SideNavItem href="/ui/breadcrumbs">مسار التنقل</SideNavItem>
        </SideNavGroup>
      </SideNavSection>
    </SideNav>
  );
}
