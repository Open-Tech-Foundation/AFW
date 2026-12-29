import { ButtonGroup, SplitButton } from "../../components/ButtonGroup.jsx";
import { Button } from "../../components/Button.jsx";
import { CommandPalette } from "../../components/CommandPalette.jsx";
import { MenuItem } from "../../components/Menu.jsx";

const COMMANDS = [
  { value: "off", label: "Off", disabled: true },
  { value: "new", label: "New", group: "File", shortcut: "Ctrl+N" },
  { value: "old", label: "Old", group: "File" },
];

export function Palette(props) {
  const options = COMMANDS.map((o) => ({ ...o, onSelect: () => props.log?.(`own ${o.value}`) }));
  return <CommandPalette defaultOpen={props.open} hotkey={props.hotkey ?? "k"} options={props.options ?? options} loading={props.loading} filter={props.filter ?? true} onInputChange={props.onInputChange} onSelect={(v) => props.log?.(v)} onOpenChange={(o) => props.log?.(o)} />;
}

export function Buttons(props) {
  return (
    <div>
      <ButtonGroup label="Zoom"><Button>Out</Button><Button>In</Button></ButtonGroup>
      <SplitButton disabled={props.disabled} loading={props.loading} menuLabel={props.menuLabel} onSelect={() => props.log?.("save")} menu={<MenuItem onSelect={() => props.log?.("as")}>Save as</MenuItem>}>Save</SplitButton>
    </div>
  );
}
