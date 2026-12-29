import { createForm } from "@opentf/afw-form";
import {
  Alert, Button, Card, Checkbox, CheckboxGroup, Combobox, DateRangePicker, Field, FormErrors, FormSection, Grid, Heading, Inline, MultiSelect, NumberField,
  PasswordField, Radio, RadioGroup, Slider, Stack, Switch, Text, TextField, TextLink, Textarea, ToggleGroup, ToggleItem,
} from "@opentf/afw-ui";

const COUNTRY = { Chennai: "India", Lisbon: "Portugal", Nairobi: "Kenya", Oslo: "Norway", Paris: "France", Quito: "Ecuador", Tokyo: "Japan" };
const CITIES = ["Chennai", "Lisbon", "Nairobi", "Oslo", "Paris", "Quito", "Tokyo"].map((label) => ({ value: label.toLowerCase(), label, description: COUNTRY[label], group: ["Lisbon", "Oslo", "Paris"].includes(label) ? "Europe" : "Elsewhere" }));
const NEEDS = ["Projector", "Whiteboard", "Catering", "Parking", "Step-free access"].map((label) => ({ value: label.toLowerCase(), label }));
const START = { name: "", email: "", password: "", city: null, stay: { start: null, end: null }, guests: null, budget: 2000, room: "", needs: [], view: "", updates: [], notes: "", terms: false };

const validate = (v) => ({
  name: v.name.trim() ? null : "Enter a name for the booking",
  email: /^\S+@\S+\.\S+$/.test(v.email) ? null : "Enter an email address, like ada@example.com",
  password: v.password.length >= 8 ? null : "Use at least 8 characters",
  city: v.city ? null : "Choose a city",
  stay: v.stay?.start && v.stay?.end ? null : "Choose the first and last day",
  guests: v.guests === null ? "Enter how many people are coming" : v.guests > 40 ? "Our largest room holds 40" : null,
  room: v.room ? null : "Choose a room",
  needs: v.needs.length > 3 ? "Choose up to 3" : null,
  view: v.view ? null : "Choose a layout",
  updates: v.updates.length ? null : "Choose at least one way to hear from us",
  terms: v.terms ? null : "Accept the terms to book",
});

export default function FormDemo() {
  const form = createForm({ initialValues: START, validate, focusError: false });
  let sent = $state(null);
  let theme = $state("light");
  const book = async (values) => {
    sent = null;
    await new Promise((resolve) => setTimeout(resolve, 900));
    if (values.name.toLowerCase() === "taken") return form.setError("name", "You already have a booking with this name");
    sent = values;
  };
  return (
    <main data-theme={theme} style="background: var(--afw-ui-canvas); color: var(--afw-ui-ink); font-family: var(--afw-ui-font); padding: 16px; border-radius: 12px; max-width: 720px">
      <Stack gap={6}>
        <Switch checked={theme === "dark"} onCheckedChange={(on) => (theme = on ? "dark" : "light")}>Dark mode</Switch>
        <Stack gap={1}>
          <Heading level={1}>Book a room</Heading>
          <Text tone="muted">
            Every field is only {"{...form.register(\"name\")}"}. Leave one empty, or press Book. Name it "taken" to see a refusal from
            the server. <TextLink href="/ui-kit/variants">All components</TextLink>
          </Text>
        </Stack>
        {sent ? (
          <Alert tone="success" title="Booked" onDismiss={() => (sent = null)}>
            {sent.guests} guests in {sent.city}, {sent.stay.start} to {sent.stay.end}. Budget ${sent.budget}.
          </Alert>
        ) : null}
        <Card>
          <form novalidate onsubmit={form.handleSubmit(book)}>
            <FormErrors form={form} />
            <FormSection title="Booking" description="Who it is for, and when.">
              <Grid columns={{ base: 1, sm: 2 }} gap={5}>
                <Field label="Booking name"><TextField {...form.register("name")} autocomplete="off" /></Field>
                <Field label="Email" description="For the confirmation"><TextField {...form.register("email")} type="email" autocomplete="email" /></Field>
                <Field label="Password"><PasswordField {...form.register("password")} autocomplete="new-password" /></Field>
                <Field label="City"><Combobox {...form.register("city")} clearable options={CITIES} placeholder="Type to search" /></Field>
                <Field label="Days"><DateRangePicker {...form.register("stay")} presets={["today", "thisWeek", "thisMonth"]} /></Field>
                <Field label="Guests"><NumberField {...form.register("guests")} min={1} end="people" /></Field>
              </Grid>
              <Field label="Budget"><Slider {...form.register("budget")} min={500} max={5000} step={100} format={(n) => `$${n}`} /></Field>
            </FormSection>
            <FormSection title="The room" description="You can change all of this until the day before.">
              <Field label="Needs" description="Up to 3"><MultiSelect {...form.register("needs")} options={NEEDS} /></Field>
              <RadioGroup label="Room" variant="card" columns={2} {...form.register("room")}>
                <Radio value="studio" description="Up to 12 people, one large table">Studio</Radio>
                <Radio value="hall" description="Up to 40 people, with a stage">Hall</Radio>
              </RadioGroup>
              <Field label="Layout">
                <ToggleGroup {...form.register("view")}>
                  <ToggleItem value="theatre">Theatre</ToggleItem>
                  <ToggleItem value="classroom">Classroom</ToggleItem>
                  <ToggleItem value="round">Round tables</ToggleItem>
                </ToggleGroup>
              </Field>
            </FormSection>
            <FormSection title="Before you book">
              <CheckboxGroup label="Updates by" {...form.register("updates")}>
                <Checkbox value="email" description="A confirmation, and a reminder the day before">Email</Checkbox>
                <Checkbox value="sms">Text message</Checkbox>
              </CheckboxGroup>
              <Field label="Notes"><Textarea {...form.register("notes")} rows="3" /></Field>
              <Field><Checkbox {...form.register("terms")}>I accept the terms</Checkbox></Field>
              <Inline gap={3}>
                <Button type="submit" variant="filled" loading={form.isSubmitting}>Book</Button>
                <Button variant="outline" onclick={() => { form.reset(); sent = null; }}>Reset</Button>
              </Inline>
            </FormSection>
          </form>
        </Card>
      </Stack>
    </main>
  );
}
