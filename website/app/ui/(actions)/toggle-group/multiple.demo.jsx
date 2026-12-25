import { Text, ToggleGroup, ToggleItem } from "@opentf/afw-ui";

export default function Multiple() {
  let days = $state(["mon", "wed"]);
  return (
    <>
      <ToggleGroup label="Repeat on" multiple value={days} onValueChange={(v) => { days = v; }}>
        <ToggleItem value="mon">Mon</ToggleItem>
        <ToggleItem value="tue">Tue</ToggleItem>
        <ToggleItem value="wed">Wed</ToggleItem>
        <ToggleItem value="thu">Thu</ToggleItem>
        <ToggleItem value="fri">Fri</ToggleItem>
      </ToggleGroup>
      <Text tone="muted">{days.length} days a week</Text>
    </>
  );
}
