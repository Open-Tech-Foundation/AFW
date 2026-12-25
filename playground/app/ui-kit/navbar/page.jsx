// The UI kit's navigation bar: a row while it fits, a Menu button when it doesn't.
import "@opentf/afw-ui-theme";
import {
  Button, Container, Heading, NavBar, NavBarActions, NavBarBrand, NavBarLink, NavBarLinks, NavBarMenu, Stack, Text, ToggleGroup, ToggleItem,
} from "@opentf/afw-ui";

export const metadata = { title: "UI Kit — Navigation bar" };

export default function NavBarDemo() {
  let theme = $state("light");
  return (
    <div data-theme={theme} style="margin: -32px; min-height: 100vh; background: var(--afw-ui-canvas); color: var(--afw-ui-ink); font-family: var(--afw-ui-font)">
      <NavBar sticky>
        <NavBarBrand href="/ui-kit">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="var(--afw-ui-accent)" d="M12 2 22 20H2z" /></svg>
          Northwind
        </NavBarBrand>
        <NavBarLinks>
          <NavBarMenu label="Products">
            <NavBarLink href="/ui-kit/navbar/analytics" description="Who visits, and what they do">Analytics</NavBarLink>
            <NavBarLink href="/ui-kit/navbar/billing" description="Invoices, taxes and payouts">Billing</NavBarLink>
            <NavBarLink href="/ui-kit/navbar/inbox" description="Every customer message in one place">Inbox</NavBarLink>
          </NavBarMenu>
          <NavBarMenu label="Company">
            <NavBarLink href="/ui-kit/navbar" exact>About us</NavBarLink>
            <NavBarLink href="/ui-kit/navbar/jobs">Jobs</NavBarLink>
          </NavBarMenu>
          <NavBarLink href="/ui-kit/navbar/pricing">Pricing</NavBarLink>
          <NavBarLink href="/ui-kit/navbar/docs">Docs</NavBarLink>
        </NavBarLinks>
        <NavBarActions><Button size="sm" variant="primary">Sign up</Button></NavBarActions>
      </NavBar>
      <Container>
        <Stack gap="md" style="padding-block: 2rem">
          <Heading level={1}>About us</Heading>
          <Text>Make the window narrower: when the links no longer fit, they move behind the Menu button.</Text>
          <ToggleGroup label="Theme" value={theme} onValueChange={(v) => (theme = v)}>
            <ToggleItem value="light">Light</ToggleItem>
            <ToggleItem value="dark">Dark</ToggleItem>
          </ToggleGroup>
          {Array.from({ length: 12 }, (_, i) => <Text key={i}>We make tools for small shops. Scroll: the bar stays at the top.</Text>)}
        </Stack>
      </Container>
    </div>
  );
}
