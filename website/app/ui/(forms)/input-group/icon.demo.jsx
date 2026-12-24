import { Field, InputGroup, TextField } from "@opentf/afw-ui";

const Search = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
    <path d="M11 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM10 10l3.5 3.5" />
  </svg>
);

export default function WithIcon() {
  return (
    <Field label="Search">
      <InputGroup start={<Search />}><TextField type="search" placeholder="Invoice or customer" /></InputGroup>
    </Field>
  );
}
