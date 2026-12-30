import { Button, CommandPalette } from "@opentf/afw-ui";

export default function Basic() {
  let open = $state(false);
  let last = $state("nothing yet");
  return (
    <>
      <Button onclick={() => { open = true; }}>Search commands</Button>
      <span>Chosen: {last}</span>
      <CommandPalette
        open={open}
        onOpenChange={(o) => { open = o; }}
        onSelect={(value, command) => { last = command.label; }}
        hotkey={false}
        options={[
          { value: "new", label: "New file", description: "In this folder", group: "File", shortcut: "Ctrl+N" },
          { value: "save", label: "Save", group: "File", shortcut: "Ctrl+S" },
          { value: "theme", label: "Switch the theme", group: "View" },
          { value: "button", label: "Button", group: "Go to", href: "/ui/button" },
          { value: "table", label: "Data table", group: "Go to", href: "/ui/data-table" },
        ]}
      />
    </>
  );
}
