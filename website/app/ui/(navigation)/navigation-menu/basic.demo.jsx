import { NavBarLink, NavBarMenu, NavigationMenu, Text } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <NavigationMenu label="Example">
      <NavBarMenu label="Components" columns={2} aside={<Text size="sm">New here? Start with the button.</Text>}>
        <NavBarLink href="/ui/button" description="Actions and links">Button</NavBarLink>
        <NavBarLink href="/ui/dialog" description="A window over the page">Dialog</NavBarLink>
        <NavBarLink href="/ui/data-table" description="Rows you can sort">Data table</NavBarLink>
        <NavBarLink href="/ui/tabs" description="One of several panels">Tabs</NavBarLink>
      </NavBarMenu>
      <NavBarMenu label="Set up">
        <NavBarLink href="/ui/installation">Installation</NavBarLink>
        <NavBarLink href="/ui/theming">Theming</NavBarLink>
      </NavBarMenu>
      <NavBarLink href="/ui/icons">Icons</NavBarLink>
    </NavigationMenu>
  );
}
