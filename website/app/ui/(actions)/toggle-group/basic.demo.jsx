import { ToggleGroup, ToggleItem } from "@opentf/afw-ui";

export default function Basic() {
  let view = $state("list");
  return (
    <ToggleGroup label="View" value={view} onValueChange={(v) => { view = v; }}>
      <ToggleItem value="list">List</ToggleItem>
      <ToggleItem value="grid">Grid</ToggleItem>
      <ToggleItem value="board">Board</ToggleItem>
    </ToggleGroup>
  );
}
