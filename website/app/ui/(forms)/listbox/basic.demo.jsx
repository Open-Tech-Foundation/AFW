import { Field, Listbox } from "@opentf/afw-ui";

const TEAMS = ["Design", "Engineering", "Finance", "Marketing", "Sales", "Support"];

export default function Basic() {
  let team = $state("Finance");
  return <Field label="Team"><Listbox options={TEAMS} value={team} onValueChange={(v) => { team = v; }} /></Field>;
}
