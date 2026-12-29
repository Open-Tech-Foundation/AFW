import { createForm } from "@opentf/afw-form";
import { Checkbox, CheckboxGroup, Radio, RadioGroup } from "../../components/Choice.jsx";
import { DateRangePicker } from "../../components/DatePicker.jsx";
import { Field, TextField } from "../../components/Field.jsx";
import { FormErrors, FormSection } from "../../components/FormLayout.jsx";
import { List, ListItem } from "../../components/List.jsx";
import { Stat } from "../../components/Stat.jsx";

export function Bound({ onForm, focusError = false }) {
  const form = createForm({
    initialValues: { name: "", people: [{ email: "" }] },
    focusError,
    validate: (v) => ({ name: v.name ? null : "Enter a name", people: v.people[0].email ? null : [{ email: "Enter an address" }] }),
  });
  onForm(form);
  return (
    <form novalidate onsubmit={form.handleSubmit(() => {})}>
      <FormErrors form={form} />
      <Field label="Name"><TextField {...form.register("name")} /></Field>
      <Field label="Email"><TextField {...form.register("people.0.email")} /></Field>
    </form>
  );
}

export function Plain({ first = null, later }) {
  let errors = $state(first);
  return (
    <form onsubmit={(e) => { e.preventDefault(); errors = later; }}>
      <FormErrors errors={errors} title="Not sent" level={3} />
      <Field label="Boat"><TextField name="boat" /></Field>
    </form>
  );
}

export function Section(props) {
  return <FormSection title="Who" description={props.description} disabled={props.disabled} layout={props.layout}><Field label="Name"><TextField name="name" /></Field></FormSection>;
}

export function Cards({ log }) {
  let plan = $state("free");
  let extras = $state([]);
  return (
    <div>
      <RadioGroup label="Plan" variant="card" columns={3} style="color: red" value={plan} onValueChange={(v) => { plan = v; log.push(v); }}>
        <Radio value="free" icon={<i />} description="For one boat">Free</Radio>
        <Radio value="team">Team</Radio>
      </RadioGroup>
      <CheckboxGroup label="Extras" variant="card" value={extras} onValueChange={(v) => { extras = v; log.push(v.join("+")); }}>
        <Checkbox value="power" description="16 A">Power</Checkbox>
        <Checkbox value="water" variant="plain">Water</Checkbox>
      </CheckboxGroup>
      <Field label="Terms" description="Read them"><Checkbox description="The short ones">I accept</Checkbox></Field>
    </div>
  );
}

export function Report(props) {
  return <DateRangePicker aria-label="Report" locale="en-GB" defaultValue={props.start} presets={props.presets ?? true} min={props.min} max={props.max} isDateDisabled={props.off} onValueChange={(r) => props.log?.(r)} />;
}

export function Rows({ log }) {
  return (
    <List label="Crew">
      <ListItem title="Ada" description="Captain" href="/ada" meta={0} actions={<button type="button">Remove</button>} />
      <ListItem title="Bo" onSelect={() => log.push("bo")} />
      <ListItem title="Cy" />
    </List>
  );
}

export const Numbers = () => (
  <div>
    <Stat label="Arrivals" value="1,284" change="12%" trend="up" description="than last week" />
    <Stat label="Refunds" value="31" change="4" trend="down" tone="success" />
    <Stat label="Berths" value={0} />
  </div>
);
