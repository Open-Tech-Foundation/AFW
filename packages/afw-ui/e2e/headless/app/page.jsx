// An app with its own look: the headless kit and Tailwind classes, without the theme and
// without a line of CSS. What it needs and can't say in classes is a gap in the kit.
import {
  Button, Checkbox, Combobox, confirm, Confirmer, CopyButton, DatePicker, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
  Field, Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuSeparator, MenuTrigger, NumberField, SearchField, Stack, Switch, Tab, Table, TabList, TabPanel, Tabs,
  Textarea, TextField, toast, Toaster, Tooltip,
} from "@opentf/afw-ui";
import { bare, button, calendar, dialog, field, frame, input, list, menu, tab } from "./classes.js";

export const metadata = { title: "Harbour desk" };

const Boat = () => (
  <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 10h12l-2 4H4zM8 10V2l4 5H8" /></svg>
);
const BERTHS = [
  { value: "a4", label: "A4", description: "12 m, power and water", group: "North pier", icon: () => <Boat /> },
  { value: "a7", label: "A7", description: "9 m, power", group: "North pier", icon: () => <Boat /> },
  { value: "c1", label: "C1", description: "18 m, taken until Friday", group: "Long quay", icon: () => <Boat />, disabled: true },
  { value: "c2", label: "C2", description: "18 m, power and water", group: "Long quay", icon: () => <Boat /> },
];
const ARRIVALS = [
  { boat: "Marlin", berth: "A4", nights: 2 },
  { boat: "Selkie", berth: "A7", nights: 1 },
  { boat: "Northern Light", berth: "C2", nights: 5 },
];

export default function Desk() {
  let berth = $state("a4");
  let arrives = $state("2026-12-23");
  let nights = $state(2);
  let boat = $state("");
  let tried = $state(false);
  let power = $state(true);
  let left = $state(false);
  let search = $state("");
  const shown = $derived(ARRIVALS.filter((a) => a.boat.toLowerCase().includes(search.toLowerCase())));
  onMount(() => (window.__afwDeskReady = true));

  const book = (event) => {
    event.preventDefault();
    tried = true;
    if (boat) toast(`${boat} has berth ${berth.toUpperCase()}.`, { title: "Booked", action: { label: "Undo", onSelect: () => (boat = "") }, tone: "success", class: "border-s-8 border-s-emerald-600" });
  };
  const cancel = async () => {
    if (await confirm({ title: "Cancel all arrivals?", description: "The boats are told by text message.", confirmLabel: "Cancel arrivals", cancelLabel: "Keep them", tone: "danger" })) toast("All arrivals are cancelled.");
  };

  return (
    <main class="mx-auto grid max-w-5xl gap-8 p-4 sm:p-8">
      <header class="flex flex-wrap items-center gap-3 border-b-2 border-teal-900 pb-5">
        <h1 class="me-auto text-3xl font-bold tracking-tight">Harbour desk</h1>
        <Tooltip content="High water at 14:20" class="border-0 bg-teal-950 px-3 py-1.5 text-sm text-white">
          <Button class={button.plain} id="tide">Tide 3.1 m</Button>
        </Tooltip>
        <Menu>
          <MenuTrigger class={button.plain}>Desk</MenuTrigger>
          <MenuContent class="py-1" classes={menu.classes} placement="bottom-end">
            <MenuItem class={menu.item} classes={menu.itemClasses} icon={<Boat />} shortcut="Ctrl+N" onSelect={() => toast("A new boat.")}>New boat</MenuItem>
            <MenuCheckboxItem class={menu.item} classes={menu.itemClasses} icon={<span class="block size-4 text-center leading-4">{left ? "✓" : ""}</span>} checked={left} onCheckedChange={(v) => (left = v)}>Show boats that left</MenuCheckboxItem>
            <MenuSeparator class="my-1 border-t-2 border-teal-900" />
            <MenuItem class={menu.danger} onSelect={cancel}>Cancel all arrivals…</MenuItem>
          </MenuContent>
        </Menu>
      </header>

      <div class="grid gap-8 md:grid-cols-[20rem_minmax(0,1fr)]">
        <form class="grid content-start gap-5" novalidate onsubmit={book} aria-label="Book a berth">
          <Field class={field.class} classes={field.classes} label="Boat" required error={tried && !boat ? "Enter the name on the hull" : undefined}>
            <TextField class={input} value={boat} onValueChange={(v) => (boat = v)} />
          </Field>
          <Field class={field.class} classes={field.classes} label="Berth">
            <Combobox class={input} classes={{ root: "relative", ...list }} options={BERTHS} value={berth} onValueChange={(v) => (berth = v)} clearable />
          </Field>
          <Field class={field.class} classes={field.classes} label="Arrives" description="Not on Christmas Day.">
            <DatePicker class={bare} classes={calendar} isDateDisabled={(d) => d === "2026-12-25"} value={arrives} onValueChange={(d) => (arrives = d)} />
          </Field>
          <Field class={field.class} classes={field.classes} label="Nights">
            <NumberField class={bare} classes={{ root: frame + " pe-0", steps: "self-stretch [&>button]:w-10 [&>button]:border-s-2 [&>button]:border-teal-900 [&>button]:text-lg [&>button]:hover:bg-amber-300" }} min={1} max={30} value={nights} onValueChange={(n) => (nights = n)} />
          </Field>
          <Switch
            classes={{ root: "flex items-center gap-3 font-semibold" }}
            class="relative h-6 w-11 cursor-pointer appearance-none border-2 border-teal-900 bg-white outline-none before:absolute before:inset-y-0.5 before:start-0.5 before:w-4 before:bg-teal-900 checked:bg-amber-400 checked:before:start-5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
            checked={power}
            onCheckedChange={(v) => (power = v)}
          >
            Shore power
          </Switch>
          <Button type="submit" class={button.main}>Book the berth</Button>
        </form>

        <Tabs defaultValue="today">
          <TabList aria-label="Arrivals" class="border-b-2 border-teal-900">
            <Tab value="today" class={tab} count={3} classes={{ count: "ms-2 bg-amber-300 px-1.5 text-sm text-teal-950" }}>Today</Tab>
            <Tab value="notes" class={tab}>Notes</Tab>
          </TabList>
          <TabPanel value="today" class="pt-5">
            <div class="mb-5 flex items-center gap-3">
              <SearchField aria-label="Search arrivals" class={bare} classes={{ root: frame + " flex-1", clear: list.clear }} value={search} onValueChange={(v) => (search = v)} />
              <CopyButton text={() => shown.map((a) => a.boat).join(", ")} label="Copy the names" showLabel class={button.plain + " whitespace-nowrap"} classes={{ tip: "bg-teal-950 px-3 py-1.5 text-sm text-white" }} />
            </div>
            <Table caption="Boats that arrive today" class="w-full border-collapse text-start" classes={{ caption: "pb-3 text-start text-xl font-bold" }}>
              <thead><tr class="border-b-2 border-teal-900 text-start"><th scope="col" class="py-2 text-start">Boat</th><th scope="col" class="text-start">Berth</th><th scope="col" class="text-end">Nights</th></tr></thead>
              <tbody>{shown.map((a) => <tr key={a.boat} class="border-b border-teal-900/30"><td class="py-3 font-semibold">{a.boat}</td><td>{a.berth}</td><td class="text-end tabular-nums">{a.nights}</td></tr>)}</tbody>
            </Table>
            <div class="mt-6">
              <Dialog>
                <DialogTrigger class={button.plain}>Message the boats</DialogTrigger>
                <DialogContent class={dialog + " flex flex-col gap-4"} classes={{ close: `grid size-9 place-items-center text-xl hover:bg-amber-300` }}>
                  <DialogTitle class="pe-10 text-2xl font-bold">Message the boats</DialogTitle>
                  <DialogDescription>All three get it by text message.</DialogDescription>
                  <Field class={field.class} classes={field.classes} label="Message"><Textarea class={input + " py-2"} classes={{ count: "text-sm tabular-nums text-teal-800 data-over:font-bold data-over:text-red-700" }} rows="3" count={160} /></Field>
                  <Checkbox classes={{ root: "flex items-center gap-3" }} class="size-5 accent-teal-900">Send a copy to me</Checkbox>
                  <div class="flex justify-end gap-3">
                    <DialogClose class={button.plain}>Not now</DialogClose>
                    <DialogClose class={button.main} value="send">Send</DialogClose>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </TabPanel>
          <TabPanel value="notes" class="pt-5">
            <Stack><p>The crane is out of use until Monday.</p><p>Ask the Selkie about her stern light.</p></Stack>
          </TabPanel>
        </Tabs>
      </div>
      <Toaster class="w-80" classes={{ toast: "w-full items-center border-2 border-teal-900 bg-white p-4 text-teal-950 shadow-[6px_6px_0] shadow-teal-900/20", body: "flex-1", action: "min-h-9 px-2 font-semibold underline underline-offset-4 hover:bg-amber-300", title: "font-bold", close: "grid size-8 place-items-center text-xl hover:bg-amber-300" }} />
      <Confirmer class={dialog} classes={{ title: "text-2xl font-bold", description: "mt-2", actions: "mt-6 gap-3", cancel: button.plain, accept: button.danger, error: "mt-3 font-medium text-red-700" }} />
    </main>
  );
}
