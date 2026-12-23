// The native form controls, the accordion and pagination, server-rendered with initial
// state: what the user sees before hydration must survive it, and stay in step after.
import {
  Accordion, AccordionItem, Checkbox, Field, Heading, Pagination, Radio, RadioGroup, Select, Textarea, TextField,
} from "@opentf/afw-ui";

export default function Forms() {
  let terms = $state(true);
  let some = $state(true);
  let plan = $state("team");
  let country = $state("in");
  let countries = $state([
    { value: "fr", label: "France" },
    { value: "in", label: "India" },
    { value: "jp", label: "Japan" },
  ]);
  let bio = $state("Line one");
  let error = $state("");
  let page = $state(5);
  let nick = $state("nick");
  return (
    <main data-theme="light" style="padding: 24px; display: grid; gap: 16px; max-width: 640px">
      <Heading level={1}>Profile</Heading>
      <form id="form" style="display: grid; gap: 16px">
        <Checkbox id="terms" name="terms" checked={terms} onCheckedChange={(v) => (terms = v)}>I accept the terms</Checkbox>
        <Checkbox id="some" indeterminate={some} onCheckedChange={() => (some = false)}>Select all</Checkbox>
        <RadioGroup id="plan" label="Plan" name="plan" value={plan} onValueChange={(v) => (plan = v)} description="Change it any time.">
          <Radio value="free">Free</Radio>
          <Radio value="team">Team</Radio>
          <Radio value="org">Organization</Radio>
        </RadioGroup>
        <Field label="Country">
          <Select name="country" value={country} onValueChange={(v) => (country = v)}>
            {countries.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Size">
          <Select name="size" value="m">
            <option value="s">Small</option>
            <option value="m">Medium</option>
          </Select>
        </Field>
        <Field label="Bio" description="Shown on your profile.">
          <Textarea name="bio" rows="3" value={bio} onValueChange={(v) => (bio = v)} />
        </Field>
        <Field label="Handle" description="Letters only." error={error} required>
          <TextField name="handle" />
        </Field>
      </form>
      <label for={nick}>Nickname</label>
      <TextField id={nick} title={`Field ${nick}`} />
      <button id="fail" type="button" onclick={() => (error = "Enter a handle")}>Validate</button>
      <button id="more" type="button" onclick={() => (countries = [{ value: "br", label: "Brazil" }, ...countries])}>More countries</button>
      <Accordion id="faq" type="single">
        <AccordionItem summary="Shipping">Ships in 2 days.</AccordionItem>
        <AccordionItem summary="Returns" open>30 days.</AccordionItem>
      </Accordion>
      <Pagination id="pages" page={page} pageCount={10} onPageChange={(p) => (page = p)} />
      <output id="state">{`${terms}|${some}|${plan}|${country}|${bio}|${page}`}</output>
    </main>
  );
}
