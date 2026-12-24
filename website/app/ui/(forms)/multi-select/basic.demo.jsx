import { Field, MultiSelect } from "@opentf/afw-ui";

const SKILLS = ["Accessibility", "CSS", "Design", "Go", "HTML", "JavaScript", "Python", "Rust", "Testing"];

export default function Basic() {
  let skills = $state(["CSS", "Rust"]);
  return (
    <Field label="Skills" description={`${skills.length} chosen`}>
      <MultiSelect name="skills" options={SKILLS} value={skills} onValueChange={(v) => { skills = v; }} />
    </Field>
  );
}
