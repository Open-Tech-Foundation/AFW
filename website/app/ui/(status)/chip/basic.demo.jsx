import { Button, Chip, ChipGroup } from "@opentf/afw-ui";

const ALL = ["Paid", "Over $500", "This month"];

export default function Basic() {
  let filters = $state(ALL);
  return (
    <>
      <ChipGroup label="Filters">
        {filters.map((name) => (
          <Chip key={name} onRemove={() => { filters = filters.filter((f) => f !== name); }}>{name}</Chip>
        ))}
      </ChipGroup>
      <Button size="sm" variant="ghost" disabled={filters.length === ALL.length} onclick={() => { filters = ALL; }}>Reset</Button>
    </>
  );
}
