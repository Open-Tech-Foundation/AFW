import { Field, SearchField, Text } from "@opentf/afw-ui";

const BOATS = ["Marlin", "Northern Light", "Selkie", "Sea Otter", "Skylark"];

export default function Basic() {
  let text = $state("");
  const found = $derived(BOATS.filter((b) => b.toLowerCase().includes(text.toLowerCase())));
  return (
    <>
      <Field label="Boats"><SearchField value={text} onValueChange={(v) => { text = v; }} /></Field>
      <Text tone="muted">{found.length ? found.join(", ") : "No boat has that name."}</Text>
    </>
  );
}
