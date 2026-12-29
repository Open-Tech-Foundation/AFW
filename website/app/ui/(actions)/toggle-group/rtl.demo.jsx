import { ToggleGroup, ToggleItem } from "@opentf/afw-ui";

export default function Rtl() {
  let view = $state("list");
  return (
    <ToggleGroup label="العرض" value={view} onValueChange={(v) => { view = v; }}>
      <ToggleItem value="list">قائمة</ToggleItem>
      <ToggleItem value="grid">شبكة</ToggleItem>
      <ToggleItem value="board">لوحة</ToggleItem>
    </ToggleGroup>
  );
}
