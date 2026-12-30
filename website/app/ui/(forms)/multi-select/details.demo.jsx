import { Avatar, Field, MultiSelect } from "@opentf/afw-ui";

const PEOPLE = [
  { value: "ada", label: "Ada Lovelace", description: "Engineering", group: "Team", icon: () => <Avatar name="Ada Lovelace" size="xs" decorative /> },
  { value: "lin", label: "Lin Chen", description: "Design", group: "Team", icon: () => <Avatar name="Lin Chen" size="xs" decorative /> },
  { value: "omar", label: "Omar Haddad", description: "Northwind", group: "Guests", icon: () => <Avatar name="Omar Haddad" size="xs" decorative /> },
];

export default function Details() {
  let reviewers = $state(["ada"]);
  return (
    <Field label="Reviewers">
      <MultiSelect clearable options={PEOPLE} value={reviewers} onValueChange={(v) => { reviewers = v; }} />
    </Field>
  );
}
