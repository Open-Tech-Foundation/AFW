import { Avatar, IconButton, List, ListItem } from "@opentf/afw-ui";

const PEOPLE = [
  { name: "سارة العتيبي", role: "المالك", seen: "اليوم" },
  { name: "عمر حداد", role: "عضو", seen: "أمس" },
];

export default function Rtl() {
  let people = $state(PEOPLE);
  return (
    <List label="الأعضاء" variant="outlined">
      {people.map((p) => (
        <ListItem
          key={p.name}
          icon={<Avatar name={p.name} size="sm" />}
          title={p.name}
          description={p.role}
          meta={p.seen}
          actions={<IconButton size="sm" variant="ghost" label={`إزالة ${p.name}`} onclick={() => { people = people.filter((x) => x !== p); }}>×</IconButton>}
        />
      ))}
    </List>
  );
}
