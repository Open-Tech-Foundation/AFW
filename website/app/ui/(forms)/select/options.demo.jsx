import { Field, Select } from "@opentf/afw-ui";

const Dot = ({ color }) => <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5" fill={color} /></svg>;
const LEVELS = [
  { value: "low", label: "Low", description: "When there is time", icon: () => <Dot color="#16a34a" /> },
  { value: "normal", label: "Normal", description: "This week", icon: () => <Dot color="#ca8a04" /> },
  { value: "high", label: "High", description: "Today", icon: () => <Dot color="#dc2626" /> },
];

export default function Options() {
  let level = $state(null);
  return (
    <Field label="Priority">
      <Select placeholder="Choose a priority" options={LEVELS} value={level} onValueChange={(v) => { level = v; }} />
    </Field>
  );
}
