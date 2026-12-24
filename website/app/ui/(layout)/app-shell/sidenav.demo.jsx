import { SideNav, SideNavGroup, SideNavItem } from "@opentf/afw-ui";

export default function Links() {
  return (
    <SideNav label="Example">
      <SideNavItem href="/ui" exact>All components</SideNavItem>
      <SideNavItem href="/ui/app-shell">App shell</SideNavItem>
      <SideNavGroup label="Navigation">
        <SideNavItem href="/ui/tabs">Tabs</SideNavItem>
        <SideNavItem href="/ui/breadcrumbs">Breadcrumbs</SideNavItem>
      </SideNavGroup>
    </SideNav>
  );
}
