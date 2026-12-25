import { Stepper } from "@opentf/afw-ui";

export default function Vertical() {
  return (
    <Stepper
      label="Import"
      orientation="vertical"
      step={2}
      steps={[
        { label: "Upload a file", description: "customers.csv" },
        { label: "Match the columns", error: "Two columns have no match" },
        { label: "Review" },
      ]}
    />
  );
}
