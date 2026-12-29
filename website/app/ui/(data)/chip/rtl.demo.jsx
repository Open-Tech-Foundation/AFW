import { Button, Chip, ChipGroup } from "@opentf/afw-ui";

const ALL = ["مدفوعة", "هذا الشهر", "أكثر من 500"];

export default function Rtl() {
  let filters = $state(ALL);
  return (
    <>
      <ChipGroup label="عوامل التصفية">
        {filters.map((name) => (
          <Chip key={name} removeLabel={`إزالة ${name}`} onRemove={() => { filters = filters.filter((f) => f !== name); }}>{name}</Chip>
        ))}
      </ChipGroup>
      <Button size="sm" variant="ghost" disabled={filters.length === ALL.length} onclick={() => { filters = ALL; }}>إعادة الضبط</Button>
    </>
  );
}
