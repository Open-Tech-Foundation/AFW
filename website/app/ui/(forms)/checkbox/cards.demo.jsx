import { Checkbox, CheckboxGroup } from "@opentf/afw-ui";

export default function Cards() {
  let extras = $state(["breakfast"]);
  return (
    <CheckboxGroup label="Extras" variant="card" columns={2} value={extras} onValueChange={(v) => { extras = v; }}>
      <Checkbox value="breakfast" description="Every morning, from 7 to 10">Breakfast</Checkbox>
      <Checkbox value="parking" description="One car, under cover">Parking</Checkbox>
      <Checkbox value="late" description="Keep the room until 2 pm">Late check-out</Checkbox>
      <Checkbox value="cot" description="For a child under two">Cot</Checkbox>
    </CheckboxGroup>
  );
}
