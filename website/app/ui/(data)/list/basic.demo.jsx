import { Avatar, Badge, IconButton, List, ListItem } from "@opentf/afw-ui";

const PEOPLE = [
  { name: "Ada Lovelace", email: "ada@example.com", role: "Owner" },
  { name: "Lin Chen", email: "lin@example.com", role: "Editor" },
  { name: "Omar Haddad", email: "omar@example.com", role: "Viewer" },
];

export default function Basic() {
  let people = $state(PEOPLE);
  let opened = $state("nobody yet");
  return (
    <>
      <List label="Members">
        {people.map((p) => (
          <ListItem
            key={p.email}
            icon={<Avatar name={p.name} size="sm" />}
            title={p.name}
            description={p.email}
            meta={<Badge>{p.role}</Badge>}
            onSelect={() => { opened = p.name; }}
            actions={<IconButton size="sm" variant="ghost" label={`Remove ${p.name}`} onclick={() => { people = people.filter((x) => x !== p); }}>×</IconButton>}
          />
        ))}
      </List>
      <span>Opened: {opened}</span>
    </>
  );
}
