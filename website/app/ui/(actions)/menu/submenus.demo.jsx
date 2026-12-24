import { Menu, MenuContent, MenuItem, MenuSub, MenuSubTrigger, MenuTrigger } from "@opentf/afw-ui";

export default function Submenus() {
  return (
    <Menu>
      <MenuTrigger>File</MenuTrigger>
      <MenuContent>
        <MenuItem>Print</MenuItem>
        <MenuSub>
          <MenuSubTrigger>Export</MenuSubTrigger>
          <MenuContent>
            <MenuItem>PDF</MenuItem>
            <MenuItem>Spreadsheet</MenuItem>
          </MenuContent>
        </MenuSub>
        <MenuItem href="/ui">All components</MenuItem>
      </MenuContent>
    </Menu>
  );
}
