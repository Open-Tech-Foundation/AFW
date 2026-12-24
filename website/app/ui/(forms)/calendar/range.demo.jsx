import { Calendar } from "@opentf/afw-ui";

export default function Range() {
  let trip = $state({ start: "2026-12-23", end: "2027-01-04" });
  return <Calendar range months={2} value={trip} onValueChange={(r) => { trip = r; }} />;
}
