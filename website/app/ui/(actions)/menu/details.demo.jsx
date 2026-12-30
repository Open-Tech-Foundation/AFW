import { Menu, MenuContent, MenuGroup, MenuItem, MenuSeparator, MenuTrigger } from "@opentf/afw-ui";

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Details() {
  return (
    <Menu>
      <MenuTrigger>Document</MenuTrigger>
      <MenuContent>
        <MenuGroup label="File">
          <MenuItem icon={<Icon d="M3 2h7l3 3v9H3zM8 7v4M6 9h4" />} shortcut="Ctrl+N">New</MenuItem>
          <MenuItem icon={<Icon d="M8 2v8M5 7l3 3 3-3M3 13h10" />} shortcut="Ctrl+S">Save</MenuItem>
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup label="Share">
          <MenuItem icon={<Icon d="M2 4h12v8H2zM2 4l6 5 6-5" />} description="They get a link to this page">Invite people</MenuItem>
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
