// FormSection, FormErrors, choice cards, date presets, Stat and List.
import { createForm } from "@opentf/afw-form";
import {
  Avatar, Badge, Button, Card, Checkbox, CheckboxGroup, Combobox, DateRangePicker, Field, FormErrors, FormSection, Grid, IconButton, List, ListItem,
  Radio, RadioGroup, Stat, Switch, TextField,
} from "@opentf/afw-ui";

const Dot = () => <svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor"><circle cx="8" cy="8" r="5" /></svg>;
const DAY = new Date().toLocaleDateString("sv"); // "2026-12-30"
const EMPTY = { name: "", city: null, stay: { start: null, end: null }, plan: "", extras: [], people: [{ email: "" }] };
const validate = (v) => ({
  name: v.name ? null : "Enter a name",
  city: v.city ? null : "Choose a city",
  stay: v.stay?.start ? null : { start: "Choose the first day" },
  plan: v.plan ? null : "Choose a plan",
  people: v.people[0].email ? null : [{ email: "Enter an address" }],
});

export default function SectionsPage() {
  const form = createForm({ initialValues: EMPTY, validate, focusError: false });
  let refuse = $state(true);
  let own = $state(null);
  let range = $state(null);
  let pressed = $state("");
  let off = $state(false);
  onMount(() => {
    window.__afwReady = true;
  });
  return (
    <main style="padding: 24px; display: grid; gap: 24px; grid-template-columns: minmax(0, 1fr)">
      <h1>Sections</h1>
      <output id="state">{[pressed, range?.start, range?.end].join("|")}</output>
      <form id="long" novalidate onsubmit={form.handleSubmit(() => refuse && form.setError("", "The server is offline"))}>
        <FormErrors form={form} class="long-errors" />
        <FormSection class="who" title="Who" description="Shown to the harbour.">
          <Field label="Name"><TextField {...form.register("name")} /></Field>
          <Field label="City"><Combobox {...form.register("city")} options={["Oslo", "Paris"]} /></Field>
          <Field label="First mate's email"><TextField {...form.register("people.0.email")} /></Field>
        </FormSection>
        <FormSection class="what" title="What" description="You can change it later." disabled={off}>
          <Field label="Days"><DateRangePicker {...form.register("stay")} /></Field>
          <RadioGroup label="Plan" variant="card" columns={3} description="Billed each month." {...form.register("plan")}>
            <Radio class="free" value="free" icon={<Dot />} description="For one boat">Free</Radio>
            <Radio class="team" value="team" icon={<Dot />} description="Up to ten boats, with a berth planner">Team</Radio>
            <Radio value="fleet" icon={<Dot />} description="No limit" disabled>Fleet</Radio>
          </RadioGroup>
          <CheckboxGroup label="Extras" variant="card" columns={2} {...form.register("extras")}>
            <Checkbox class="power" value="power" description="16 A at the berth">Shore power</Checkbox>
            <Checkbox value="water">Water</Checkbox>
          </CheckboxGroup>
        </FormSection>
        <Button type="submit" id="save">Save</Button>
        <Button id="reset" onclick={() => form.reset()}>Reset</Button>
        <Switch id="refuse" checked={refuse} onCheckedChange={(v) => (refuse = v)}>Refuse</Switch>
        <Switch id="off" checked={off} onCheckedChange={(v) => (off = v)}>Turn off</Switch>
      </form>
      <form id="own" onsubmit={(e) => { e.preventDefault(); own = { boat: "Enter the boat" }; }}>
        <FormErrors errors={own} class="own-errors" title="Not sent" level={3} />
        <Field label="Boat" error={own?.boat}><TextField name="boat" oninput={() => (own = null)} /></Field>
        <Button type="submit" id="send">Send</Button>
      </form>
      <Checkbox description="Once a week, on Monday" class="plain-box">Newsletter</Checkbox>
      <Field label="Report"><DateRangePicker class="report" presets max={DAY} value={range} onValueChange={(v) => (range = v)} /></Field>
      <Field label="Season"><DateRangePicker class="season" min="2026-04-01" presets={["thisYear", { label: "Summer", range: { start: "2026-06-01", end: "2026-08-31" } }, { label: "Long ago", range: () => ({ start: "2020-01-01", end: "2020-12-31" }) }]} value={range} onValueChange={(v) => (range = v)} /></Field>
      <Grid columns={{ base: 1, sm: 3 }}>
        <Card><Stat class="up" label="Arrivals" icon={<Dot />} value="1,284" change="12%" trend="up" description="than last week" /></Card>
        <Card><Stat class="less" label="Refunds" value="31" change="4" trend="down" tone="success" /></Card>
        <Card><Stat label="Berths" value="96" /></Card>
      </Grid>
      <List label="Crew" variant="outlined" class="crew">
        <ListItem class="ada" icon={<Avatar name="Ada Lovelace" size="sm" />} title="Ada Lovelace" description="Captain" meta="Today" href="/forms/" actions={<IconButton id="remove" label="Remove Ada" onclick={() => (pressed = "remove")}>×</IconButton>} />
        <ListItem class="bo" icon={<Avatar name="Bo Ek" size="sm" />} title="Bo Ek" description="Deckhand" onSelect={() => (pressed = "bo")} meta={<Badge>New</Badge>} />
        <ListItem title="Night watch" description="Nobody yet, and this line is long enough to need more room than a phone has for it" />
      </List>
    </main>
  );
}
