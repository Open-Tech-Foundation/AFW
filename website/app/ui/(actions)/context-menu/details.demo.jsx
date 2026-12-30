import { Card, ContextMenu, ContextMenuTrigger, MenuContent, MenuItem, MenuSeparator, MenuSub, MenuSubTrigger, TextLink } from "@opentf/afw-ui";

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Details() {
  let last = $state("Right-click it, or focus the name and press F2.");
  const rename = () => { last = "Rename"; };
  const duplicate = () => { last = "Duplicate"; };
  const remove = () => { last = "Delete"; };

  // The menu only shows the shortcuts. This is what makes them work.
  const onKey = (e) => {
    const run = e.key === "F2" ? rename
      : e.key === "Delete" ? remove
      : e.ctrlKey && e.key.toLowerCase() === "d" ? duplicate
      : null;
    if (!run) return;
    e.preventDefault();
    run();
  };

  return (
    <ContextMenu label="Budget.xlsx">
      <ContextMenuTrigger onkeydown={onKey}>
        <Card>
          <p><TextLink href="/ui/context-menu">Budget.xlsx</TextLink></p>
          <p>{last}</p>
        </Card>
      </ContextMenuTrigger>
      <MenuContent>
        <MenuItem icon={<Icon d="M10.5 2.5l3 3L6 13H3v-3z" />} shortcut="F2" onSelect={rename}>Rename</MenuItem>
        <MenuItem icon={<Icon d="M6 6h8v8H6zM10 6V2H2v8h4" />} shortcut="Ctrl+D" onSelect={duplicate}>Duplicate</MenuItem>
        <MenuSub>
          <MenuSubTrigger icon={<Icon d="M8 10V2M5 5l3-3 3 3M3 9v5h10V9" />}>Share</MenuSubTrigger>
          <MenuContent>
            <MenuItem onSelect={() => { last = "Copy link"; }}>Copy link</MenuItem>
            <MenuItem onSelect={() => { last = "Email"; }}>Email</MenuItem>
          </MenuContent>
        </MenuSub>
        <MenuSeparator />
        <MenuItem tone="danger" icon={<Icon d="M2.5 4h11M6 4V2h4v2M4 4l.7 10h6.6L12 4" />} shortcut="Delete" onSelect={remove}>Delete</MenuItem>
      </MenuContent>
    </ContextMenu>
  );
}
