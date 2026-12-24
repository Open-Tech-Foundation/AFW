import { Combobox, Field } from "@opentf/afw-ui";

const COUNTRIES = ["Brazil", "Canada", "France", "Germany", "India", "Indonesia", "Ireland", "Italy", "Japan", "Kenya", "Mexico", "Norway"];

export default function Basic() {
  let country = $state("India");
  return (
    <>
      <Field label="Country">
        <Combobox options={COUNTRIES} value={country} onValueChange={(v) => { country = v; }} />
      </Field>
      <span>Chosen: {country ?? "none"}</span>
    </>
  );
}
