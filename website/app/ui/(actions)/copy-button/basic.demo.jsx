import { CopyButton, Field, InputGroup, TextField } from "@opentf/afw-ui";

const LINK = "https://example.com/join/7f3k";

export default function Basic() {
  return (
    <Field label="Invite link">
      <InputGroup end={<CopyButton text={LINK} label="Copy the invite link" size="sm" />}>
        <TextField readonly value={LINK} />
      </InputGroup>
    </Field>
  );
}
