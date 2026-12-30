import { Avatar, Combobox, Field } from "@opentf/afw-ui";

const PEOPLE = [
  { value: "ada", label: "Ada Lovelace", description: "ada@example.com", group: "Team", icon: () => <Avatar name="Ada Lovelace" size="xs" decorative /> },
  { value: "lin", label: "Lin Chen", description: "lin@example.com", group: "Team", icon: () => <Avatar name="Lin Chen" size="xs" decorative /> },
  { value: "omar", label: "Omar Haddad", description: "omar@northwind.example", group: "Guests", icon: () => <Avatar name="Omar Haddad" size="xs" decorative /> },
];

export default function Details() {
  let owner = $state("lin");
  return (
    <Field label="Owner">
      <Combobox clearable options={PEOPLE} value={owner} onValueChange={(v) => { owner = v; }} />
    </Field>
  );
}
