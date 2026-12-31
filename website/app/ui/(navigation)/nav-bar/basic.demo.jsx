import { Button, NavBar, NavBarActions, NavBarBrand, NavBarLink, NavBarLinks, NavBarMenu } from "@opentf/afw-ui";

const Logo = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <circle cx="12" cy="12" r="12" fill="#0d9668" />
    <path d="M12 4l4.5 14L12 15l-4.5 3z" fill="white" />
  </svg>
);

export default function Basic() {
  return (
    <NavBar>
      <NavBarBrand href="/ui"><Logo /> Northwind</NavBarBrand>
      <NavBarLinks label="Example">
        <NavBarMenu label="Components">
          <NavBarLink href="/ui/button" description="Actions and links">Button</NavBarLink>
          <NavBarLink href="/ui/data-table" description="Rows you can sort and select">Data table</NavBarLink>
        </NavBarMenu>
        <NavBarLink href="/ui/nav-bar">Navigation bar</NavBarLink>
        <NavBarLink href="/ui/icons">Icons</NavBarLink>
      </NavBarLinks>
      <NavBarActions><Button size="sm" variant="filled" href="/ui/installation">Sign up</Button></NavBarActions>
    </NavBar>
  );
}
