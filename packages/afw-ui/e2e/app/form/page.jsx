import { createForm } from "@opentf/afw-form";
import {
  Button, Checkbox, CheckboxGroup, Combobox, DatePicker, DateRangePicker, Field, FileUpload, MultiSelect, NumberField, PasswordField,
  Radio, RadioGroup, RangeSlider, Select, Slider, Switch, TextField, Textarea, ToggleGroup, ToggleItem,
} from "@opentf/afw-ui";

const CITIES = [{ value: "maa", label: "Chennai" }, { value: "par", label: "Paris" }, { value: "tyo", label: "Tokyo" }];
const FIELDS = ["email", "password", "about", "country", "seats", "volume", "price", "city", "skills", "due", "stay", "view", "files", "plan", "topics", "terms"];
const isEmpty = (v) => v == null || v === "" || v === false || (Array.isArray(v) && !v.length) || (typeof v === "object" && "start" in v && !v.start);
const validate = (values) => Object.fromEntries(FIELDS.filter((k) => isEmpty(values[k])).map((k) => [k, `${k} is required`]));

// Every field of the kit in one form. It starts with no values at all: the hardest case.
export default function FormPage() {
  const form = createForm({ validate });
  let sent = $state("");
  onMount(() => {
    window.__form = form;
    window.__afwReady = true;
  });
  return (
    <main style="padding: 24px; max-inline-size: 30rem">
      <h1>Form</h1>
      <form novalidate onsubmit={form.handleSubmit((values) => (sent = JSON.stringify(values)))} style="display: grid; gap: 16px">
        <Field label="Email" description="For receipts"><TextField {...form.register("email")} type="email" /></Field>
        <Field label="Password"><PasswordField {...form.register("password")} /></Field>
        <Field label="About"><Textarea {...form.register("about")} /></Field>
        <Field label="Country"><Select {...form.register("country")}><option value="">Choose</option><option value="in">India</option><option value="fr">France</option></Select></Field>
        <Field label="Seats"><NumberField {...form.register("seats")} min={1} max={9} /></Field>
        <Field label="Volume"><Slider {...form.register("volume")} /></Field>
        <Field label="Price"><RangeSlider {...form.register("price")} max={500} /></Field>
        <Field label="City"><Combobox {...form.register("city")} options={CITIES} /></Field>
        <Field label="Skills"><MultiSelect {...form.register("skills")} options={CITIES} /></Field>
        <Field label="Due"><DatePicker {...form.register("due")} /></Field>
        <Field label="Stay"><DateRangePicker {...form.register("stay")} /></Field>
        <Field label="View"><ToggleGroup {...form.register("view")}><ToggleItem value="list">List</ToggleItem><ToggleItem value="grid">Grid</ToggleItem></ToggleGroup></Field>
        <Field label="Receipts"><FileUpload {...form.register("files")} multiple /></Field>
        <RadioGroup label="Plan" {...form.register("plan")}><Radio value="free">Free</Radio><Radio value="team">Team</Radio></RadioGroup>
        <CheckboxGroup label="Topics" {...form.register("topics")}><Checkbox value="billing">Billing</Checkbox><Checkbox value="security">Security</Checkbox></CheckboxGroup>
        <Switch {...form.register("alerts")}>Alerts</Switch>
        <Field><Checkbox {...form.register("terms")}>I accept the terms</Checkbox></Field>
        <Button type="submit">Save</Button>
        <output id="sent" style="overflow-wrap: anywhere">{sent}</output>
      </form>
    </main>
  );
}
