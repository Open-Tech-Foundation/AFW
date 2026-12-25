import { Button, NavBar, NavBarActions, NavBarBrand, NavBarLink, NavBarLinks, NavBarMenu } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <NavBar>
      <NavBarBrand href="/ui">Northwind</NavBarBrand>
      <NavBarLinks label="Example">
        <NavBarMenu label="Components">
          <NavBarLink href="/ui/button" description="Actions and links">Button</NavBarLink>
          <NavBarLink href="/ui/data-table" description="Rows you can sort and select">Data table</NavBarLink>
        </NavBarMenu>
        <NavBarLink href="/ui/nav-bar">Navigation bar</NavBarLink>
        <NavBarLink href="/ui/icons">Icons</NavBarLink>
      </NavBarLinks>
      <NavBarActions><Button size="sm" variant="filled">Sign up</Button></NavBarActions>
    </NavBar>
  );
}
