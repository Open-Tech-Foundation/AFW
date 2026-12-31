import { Alert, Button, Field, FormErrors, TextField } from "@opentf/afw-ui";

export default function Own() {
  let errors = $state(null);
  let sent = $state(null);
  const send = (event) => {
    event.preventDefault();
    const boat = new FormData(event.currentTarget).get("boat");
    errors = boat ? null : { boat: "Enter the name on the hull" };
    sent = boat || null;
  };
  return (
    <form novalidate onsubmit={send} style={{ display: "grid", gap: "16px" }}>
      <FormErrors errors={errors} title="Your request wasn't sent" level={3} />
      <Field label="Boat" error={errors?.boat}><TextField name="boat" /></Field>
      <Button type="submit" variant="filled">Send</Button>
      {sent ? <Alert tone="success">We have your request for {sent}.</Alert> : null}
    </form>
  );
}
