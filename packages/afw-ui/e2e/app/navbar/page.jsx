// The site navigation bar, server-rendered at /navbar.
import { Button, NavBar, NavBarActions, NavBarBrand, NavBarLink, NavBarLinks, NavBarMenu } from "@opentf/afw-ui";

export default function NavBarPage() {
  let pricing = $state("Pricing");
  onMount(() => {
    window.rename = (text) => (pricing = text);
    window.__afwReady = true;
  });
  return (
    <>
      <NavBar sticky>
        <NavBarBrand href="/">Acme</NavBarBrand>
        <NavBarLinks>
          <NavBarMenu label="Products" id="products">
            <NavBarLink href="/analytics" description="Who visits, and why" id="analytics">Analytics</NavBarLink>
            <NavBarLink href="/billing">Billing</NavBarLink>
          </NavBarMenu>
          <NavBarMenu label="Company" id="company">
            <NavBarLink href="/navbar" id="here">About us</NavBarLink>
            <NavBarLink href="/jobs">Jobs</NavBarLink>
          </NavBarMenu>
          <NavBarLink href="/pricing" id="pricing">{pricing}</NavBarLink>
          <NavBarLink href="/docs" id="docs">Docs</NavBarLink>
        </NavBarLinks>
        <NavBarActions><Button size="sm" id="signin">Sign in</Button></NavBarActions>
      </NavBar>
      <main style="padding: 1rem"><h1>About us</h1><p id="below">Text</p><button id="after">After</button></main>
    </>
  );
}
