import { Combobox } from "../../components/Combobox.jsx";
import { Listbox } from "../../components/Listbox.jsx";
import { MultiSelect } from "../../components/MultiSelect.jsx";
import { Menu, MenuContent, MenuGroup, MenuItem, MenuTrigger } from "../../components/Menu.jsx";
import { Select } from "../../components/Choice.jsx";

const ROWS = [
  { value: 1, label: "Ann", description: "Design", group: "Team", icon: () => <b>A</b> },
  { value: 2, label: "Bo", group: "Guests" },
  { value: 3, label: "Cy", group: "Team", disabled: true },
  "Me",
];

export function Lists(props) {
  let one = $state(1);
  let many = $state([1, 2]);
  return (
    <div>
      <Combobox aria-label="One" clearable loading={props.loading} options={props.options ?? ROWS} value={one} onValueChange={(v) => { one = v; props.log?.(v); }} />
      <MultiSelect aria-label="Many" clearable disabled={props.disabled} options={ROWS} value={many} onValueChange={(v) => { many = v; props.log?.(v); }} />
      <Listbox aria-label="List" options={ROWS} />
    </div>
  );
}

export function Selects(props) {
  let picked = $state(props.value);
  let options = $state(props.late ? [] : ROWS);
  return (
    <div>
      <Select aria-label="Pick" placeholder="Choose" options={options} value={picked} onValueChange={(v) => { picked = v; props.log?.(v); }} />
      <button type="button" data-testid="load" onclick={() => (options = ROWS)}>load</button>
    </div>
  );
}

export function Items() {
  return (
    <Menu>
      <MenuTrigger>File</MenuTrigger>
      <MenuContent>
        <MenuGroup label="Document">
          <MenuItem icon={<i />} shortcut="⌘+Shift++" description="To disk">Save</MenuItem>
          <MenuItem>Print</MenuItem>
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
