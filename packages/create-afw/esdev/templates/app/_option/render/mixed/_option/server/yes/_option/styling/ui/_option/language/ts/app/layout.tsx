import {
  AppShell, AppShellHeader, AppShellMain, AppShellMenuButton, AppShellSidebar, SideNav, SideNavItem,
} from "@opentf/afw-ui";

// The frame around every page. On a narrow screen the sidebar becomes a drawer.
export default function Layout({ children }: { children: unknown }) {
  return (
    <AppShell>
      <AppShellHeader>
        <AppShellMenuButton />
        <strong>{{name}}</strong>
      </AppShellHeader>
      <AppShellSidebar label="Main navigation">
        <SideNav label="Main">
          <SideNavItem href="/" exact>Home</SideNavItem>
          <SideNavItem href="/about">About</SideNavItem>
          <SideNavItem href="/todos">Todos</SideNavItem>
          <SideNavItem href="/dashboard">Dashboard</SideNavItem>
        </SideNav>
      </AppShellSidebar>
      <AppShellMain>{children}</AppShellMain>
    </AppShell>
  );
}
