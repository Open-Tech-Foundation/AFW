import { Calendar } from "@opentf/afw-ui";

export default function Basic() {
  let day = $state("2026-12-23");
  return <Calendar value={day} onValueChange={(d) => { day = d; }} />;
}
