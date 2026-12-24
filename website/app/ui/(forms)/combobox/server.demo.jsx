import { Combobox, Field } from "@opentf/afw-ui";

const PEOPLE = [
  { value: "u1", label: "Ada Lovelace" },
  { value: "u2", label: "Alan Turing" },
  { value: "u3", label: "Grace Hopper" },
  { value: "u4", label: "Margaret Hamilton" },
];
// Stands in for your server.
const search = (text) => new Promise((resolve) => {
  setTimeout(() => resolve(PEOPLE.filter((p) => p.label.toLowerCase().includes(text.toLowerCase()))), 300);
});

export default function Server() {
  let options = $state(PEOPLE);
  let latest = "";
  const find = async (text) => {
    latest = text;
    const found = await search(text);
    if (text === latest) options = found; // a slower, older answer is dropped
  };
  return (
    <Field label="Assign to">
      <Combobox name="assignee" filter={false} options={options} onInputChange={find} placeholder="Search people" />
    </Field>
  );
}
