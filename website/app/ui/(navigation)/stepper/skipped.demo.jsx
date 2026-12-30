import { Stepper } from "@opentf/afw-ui";

export default function Skipped() {
  return <Stepper label="Booking" step={3} steps={[{ label: "Dates" }, { label: "Extras", skipped: true }, { label: "Payment" }, { label: "Done" }]} />;
}
