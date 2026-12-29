import { Avatar } from "../../components/Avatar.jsx";
import { Combobox } from "../../components/Combobox.jsx";
import { Confirmer } from "../../components/Confirm.jsx";
import { DataTable } from "../../components/DataTable.jsx";
import { DatePicker } from "../../components/DatePicker.jsx";
import { Field } from "../../components/Field.jsx";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "../../components/Menu.jsx";
import { Pagination } from "../../components/Navigation.jsx";
import { NumberField } from "../../components/Number.jsx";
import { Tab, TabList, Tabs } from "../../components/Tabs.jsx";
import { toast, Toaster } from "../../components/Toast.jsx";
import { Tooltip } from "../../components/Tooltip.jsx";

export function Everything() {
  return (
    <main>
      <Field label="Berth" classes={{ label: "my-label" }}>
        <Combobox class="my-input" classes={{ root: "my-root", clear: "my-clear" }} options={["A4", "A7"]} value="A4" clearable />
      </Field>
      <NumberField aria-label="Nights" classes={{ root: "my-number", steps: "my-steps" }} />
      <Tabs defaultValue="a"><TabList aria-label="Tabs"><Tab value="a" icon={<i />} classes={{ icon: "my-icon" }}>A</Tab></TabList></Tabs>
      <Menu>
        <MenuTrigger>Menu</MenuTrigger>
        <MenuContent classes={{ popup: "my-popup" }}><MenuItem shortcut="Ctrl+N" classes={{ shortcut: "my-shortcut" }}>New</MenuItem></MenuContent>
      </Menu>
      <Tooltip content="Hint" class="my-hint"><button type="button">Tide</button></Tooltip>
      <Avatar name="Ada Lovelace" classes={{ initials: "my-initials" }} />
      <DataTable caption="Boats" columns={[{ key: "id", label: "Boat" }, { key: "berth", label: "Berth" }]} rows={[{ id: "Marlin", berth: "A4" }]} classes={{ row: "my-row", cell: "my-cell" }} />
      <Pagination page={1} pageCount={3} classes={{ link: "my-page" }} />
      <DatePicker aria-label="Arrives" classes={{ popup: "my-calendar", day: "my-day" }} />
      <button type="button" data-testid="toast" onclick={() => toast("Booked", { class: "this-toast" })}>Toast</button>
      <Toaster classes={{ toast: "my-toast", message: "my-message" }} />
      <Confirmer class="my-question" classes={{ accept: "my-accept" }} />
    </main>
  );
}
