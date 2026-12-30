import { Avatar, Field, Listbox } from "@opentf/afw-ui";

const PEOPLE = [
  { value: "ada", label: "Ada Lovelace", description: "Engineering", group: "Team", icon: () => <Avatar name="Ada Lovelace" size="sm" decorative /> },
  { value: "lin", label: "Lin Chen", description: "Design", group: "Team", icon: () => <Avatar name="Lin Chen" size="sm" decorative /> },
  { value: "omar", label: "Omar Haddad", description: "Northwind", group: "Guests", icon: () => <Avatar name="Omar Haddad" size="sm" decorative /> },
];

export default function Several() {
  let invited = $state(["lin"]);
  return (
    <Field label="Invite" description={`${invited.length} invited`}>
      <Listbox multiple options={PEOPLE} value={invited} onValueChange={(v) => { invited = v; }} />
    </Field>
  );
}
