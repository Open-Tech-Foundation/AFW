import { createForm } from "@opentf/afw-form";
import { Alert, Button, Field, FormErrors, FormSection, Radio, RadioGroup, Textarea, TextField } from "@opentf/afw-ui";

const validate = (v) => ({
  name: v.name ? null : "Enter the name of your team",
  email: /^\S+@\S+$/.test(v.email) ? null : "Enter an email address, like ada@example.com",
  plan: v.plan ? null : "Choose a plan",
});

export default function Basic() {
  const form = createForm({ initialValues: { name: "", about: "", email: "", plan: "" }, validate, focusError: false });
  let saved = $state(false);
  return (
    <form novalidate onsubmit={form.handleSubmit(() => { saved = true; })}>
      <FormErrors form={form} level={3} />
      <FormSection title="Team" description="Shown to everyone you invite." level={3}>
        <Field label="Name"><TextField {...form.register("name")} /></Field>
        <Field label="About"><Textarea rows="2" {...form.register("about")} /></Field>
      </FormSection>
      <FormSection title="Billing" description="You can change this later." level={3}>
        <Field label="Email for invoices"><TextField type="email" {...form.register("email")} /></Field>
        <RadioGroup label="Plan" variant="card" columns={2} {...form.register("plan")}>
          <Radio value="free" description="Up to three people">Free</Radio>
          <Radio value="team" description="$12 a month for each person">Team</Radio>
        </RadioGroup>
        <Button type="submit" variant="filled">Save</Button>
        {saved ? <Alert tone="success">Your team is ready.</Alert> : null}
      </FormSection>
    </form>
  );
}
