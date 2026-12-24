import { Field, MultiSelect } from "@opentf/afw-ui";

export default function Custom() {
  return (
    <>
      <Field label="Labels" description="Type anything and press Enter.">
        <MultiSelect allowCustomValue options={["bug", "docs", "feature"]} defaultValue={["docs"]} />
      </Field>
      <Field label="Reviewers" description="Up to 2.">
        <MultiSelect max={2} placeholder="Choose people" options={["Ada", "Alan", "Grace", "Margaret"]} />
      </Field>
    </>
  );
}
