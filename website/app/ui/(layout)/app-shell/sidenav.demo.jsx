import { SideNav, SideNavGroup, SideNavItem, SideNavSection } from "@opentf/afw-ui";

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Links() {
  return (
    <SideNav label="Example">
      <SideNavItem href="/ui" exact icon={<Icon d="M2 7.5 8 2l6 5.5V14H2V7.5Z" />}>All components</SideNavItem>
      <SideNavItem href="/ui/app-shell" icon={<Icon d="M2 3h12v10H2V3ZM6 3v10" />} badge="New">App shell</SideNavItem>
      <SideNavSection title="More">
        <SideNavGroup label="Navigation" icon={<Icon d="M3 4h10M3 8h10M3 12h6" />}>
          <SideNavItem href="/ui/tabs">Tabs</SideNavItem>
          <SideNavItem href="/ui/breadcrumbs">Breadcrumbs</SideNavItem>
        </SideNavGroup>
      </SideNavSection>
    </SideNav>
  );
}
