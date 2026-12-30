import { Collapsible, CollapsibleContent, CollapsibleTrigger, Field, NumberField, Stack, TextField } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Stack>
      <Field label="Address"><TextField value="db.example.com" /></Field>
      <Collapsible>
        <CollapsibleTrigger variant="ghost">Advanced settings</CollapsibleTrigger>
        <CollapsibleContent>
          <Field label="Port"><NumberField value={5432} /></Field>
        </CollapsibleContent>
      </Collapsible>
    </Stack>
  );
}
