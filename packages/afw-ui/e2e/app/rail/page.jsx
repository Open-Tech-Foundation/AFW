// The sidebar in full, server-rendered at /rail: icons, badges, sections, a group, a footer, and
// collapsed to its icons from the start (as from a cookie).
import {
  AppShell, AppShellCollapseButton, AppShellHeader, AppShellMain, AppShellMenuButton, AppShellSidebar,
  AppShellSidebarFooter, SideNav, SideNavGroup, SideNavItem, SideNavSection,
} from "@opentf/afw-ui";

const Dot = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8" /></svg>;

export default function RailPage() {
  let collapsed = $state(true);
  let log = $state("");
  onMount(() => { window.__afwReady = true; });
  return (
    <AppShell collapsed={collapsed} onCollapsedChange={(next) => { collapsed = next; log = `${log} ${next}`; }}>
      <AppShellHeader>
        <AppShellMenuButton />
        <strong>Console</strong>
      </AppShellHeader>
      <AppShellSidebar label="Main navigation">
        <SideNav label="Main">
          <SideNavItem href="/" exact icon={<Dot />} id="home">Overview</SideNavItem>
          <SideNavItem href="/inbox" icon={<Dot />} badge={3} id="inbox">Inbox</SideNavItem>
          <SideNavItem href="/zebra" id="plain">Zebra</SideNavItem>
          <SideNavSection title="Workspace">
            <SideNavItem href="/team" icon={<Dot />}>Team</SideNavItem>
            <SideNavGroup label="Layouts" icon={<Dot />}>
              <SideNavItem href="/rail" id="here">Icon strip</SideNavItem>
            </SideNavGroup>
          </SideNavSection>
          {Array.from({ length: 24 }, (_, i) => <SideNavItem key={i} href={`/more/${i}`} icon={<Dot />}>{`More ${i}`}</SideNavItem>)}
        </SideNav>
        <AppShellSidebarFooter><AppShellCollapseButton id="collapse" /></AppShellSidebarFooter>
      </AppShellSidebar>
      <AppShellMain>
        <h1>Icon strip</h1>
        <output id="log">{log}</output>
      </AppShellMain>
    </AppShell>
  );
}
