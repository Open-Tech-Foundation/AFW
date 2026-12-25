// The UI kit's app shell: header, side navigation (collapsible; a drawer on narrow screens),
// breadcrumbs, page header, a card grid and pagination.
import "@opentf/afw-ui-theme";
import {
  AppShell, AppShellCollapseButton, AppShellHeader, AppShellMain, AppShellMenuButton, AppShellSidebar, AppShellSidebarFooter,
  Breadcrumbs, Button, Card, Grid, Inline, PageHeader, Pagination, SideNav, SideNavGroup,
  SideNavItem, SideNavSection, Stack, toast, Toaster,
} from "@opentf/afw-ui";

export const metadata = { title: "UI Kit — App shell" };

const PROJECTS = [
  { name: "Atlas", desc: "Shipping dashboard for the logistics team.", status: "Healthy" },
  { name: "Beacon", desc: "Alerting and on-call rotation.", status: "2 alerts" },
  { name: "Cobalt", desc: "Billing service and invoices.", status: "Healthy" },
  { name: "Delta", desc: "Data warehouse exports.", status: "Paused" },
  { name: "Ember", desc: "Customer support inbox.", status: "Healthy" },
  { name: "Fjord", desc: "Search indexing pipeline.", status: "Degraded" },
];

const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d={d} /></svg>
);

export default function AppShellDemo() {
  let page = $state(1);
  return (
    <div data-theme="light" style="margin: -32px; font-family: var(--afw-ui-font)">
      <AppShell>
        <AppShellHeader>
          <AppShellMenuButton />
          <strong style="font-size: 15px">Acme Console</strong>
          <span style="margin-inline-start: auto" />
          <Button variant="ghost">Help</Button>
          <Button>Sign out</Button>
        </AppShellHeader>
        <AppShellSidebar label="Main navigation">
          <SideNav label="Main">
            <SideNavItem href="/ui-kit" exact icon={<Icon d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />}>Components</SideNavItem>
            <SideNavItem href="/ui-kit/shell/inbox" icon={<Icon d="M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z" />} badge={3}>Inbox</SideNavItem>
            <SideNavSection title="Workspace">
              <SideNavItem href="/ui-kit/shell" exact icon={<Icon d="M3 6h7l2 2h9v11H3z" />}>Projects</SideNavItem>
              <SideNavItem href="/ui-kit/shell/members" icon={<Icon d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0" />}>Members</SideNavItem>
              <SideNavItem href="/ui-kit/shell/billing">Billing (no icon)</SideNavItem>
            </SideNavSection>
            <SideNavSection title="Account">
              <SideNavGroup label="Settings" icon={<Icon d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6" />}>
                <SideNavItem href="/ui-kit/shell/profile">Profile</SideNavItem>
                <SideNavItem href="/ui-kit/shell/security">Security</SideNavItem>
              </SideNavGroup>
            </SideNavSection>
          </SideNav>
          <AppShellSidebarFooter><AppShellCollapseButton /></AppShellSidebarFooter>
        </AppShellSidebar>
        <AppShellMain>
          <Stack gap="lg">
            <div>
              <Breadcrumbs items={[{ label: "Workspace", href: "/ui-kit" }, { label: "Projects", href: "/ui-kit/shell" }]} />
              <PageHeader title="Projects" description="Everything your team runs, at a glance.">
                <Button>Export</Button>
                <Button variant="primary" onclick={() => toast("Project created", { tone: "success" })}>New project</Button>
              </PageHeader>
            </div>
            <Grid min="15rem">
              {PROJECTS.map((p) => (
                <Card key={p.name}>
                  <h2>{p.name}</h2>
                  <p>{p.desc}</p>
                  <footer>
                    <Inline gap="sm" justify="between" style="inline-size: 100%">
                      <span style="color: var(--afw-ui-muted); font-size: 13px">{p.status}</span>
                      <Button size="sm">Open</Button>
                    </Inline>
                  </footer>
                </Card>
              ))}
            </Grid>
            <Pagination page={page} pageCount={8} onPageChange={(p) => (page = p)} />
          </Stack>
        </AppShellMain>
      </AppShell>
      <Toaster />
    </div>
  );
}
