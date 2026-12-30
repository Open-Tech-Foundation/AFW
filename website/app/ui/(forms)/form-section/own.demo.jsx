import { Button, Field, FormErrors, TextField } from "@opentf/afw-ui";

export default function Own() {
  let errors = $state(null);
  const send = (event) => {
    event.preventDefault();
    const boat = new FormData(event.currentTarget).get("boat");
    errors = boat ? null : { boat: "Enter the name on the hull" };
  };
  return (
    <form novalidate onsubmit={send} style={{ display: "grid", gap: "16px" }}>
      <FormErrors errors={errors} title="Your request wasn't sent" level={3} />
      <Field label="Boat" error={errors?.boat}><TextField name="boat" /></Field>
      <Button type="submit" variant="filled">Send</Button>
    </form>
  );
}
