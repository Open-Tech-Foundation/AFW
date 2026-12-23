import { Combobox } from "../../components/Combobox.jsx";
import { MultiSelect } from "../../components/MultiSelect.jsx";
import { Field } from "../../components/Field.jsx";

const FRUIT = ["Apple", "Apricot", "Banana", { value: "cherry", label: "Cherry", disabled: true }, "Grape", "Mango"];

export function Basic(props) {
  let fruit = $state(props.initial);
  return (
    <form data-testid="form">
      <Field label="Fruit" description="Pick one.">
        <Combobox name="fruit" options={FRUIT} value={fruit} allowCustomValue={props.custom} onValueChange={(v) => { fruit = v; props.log?.(v); }} />
      </Field>
      <output data-testid="value">{String(fruit)}</output>
      <button type="button" data-testid="set">set</button>
      <button type="button" data-testid="pick-mango" onclick={() => (fruit = "Mango")}>mango</button>
    </form>
  );
}

export function Uncontrolled() {
  return (
    <form data-testid="form">
      <Combobox aria-label="Fruit" name="fruit" defaultValue="Grape" options={FRUIT} />
    </form>
  );
}

export function Many(props) {
  let fruit = $state(props.initial ?? ["Banana"]);
  let found = $state(FRUIT);
  return (
    <form data-testid="form">
      <Field label="Fruit" description="Pick some." required>
        <MultiSelect name="fruit" options={found} value={fruit} max={props.max} allowCustomValue={props.custom} filter={!props.remote} onValueChange={(v) => { fruit = v; props.log?.(v); }} />
      </Field>
      <button type="button" data-testid="search" onclick={() => (found = ["Kiwi"])}>search</button>
    </form>
  );
}
