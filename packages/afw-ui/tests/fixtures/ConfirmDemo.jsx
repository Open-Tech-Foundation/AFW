import { Confirmer } from "../../components/Confirm.jsx";

export function Page(props) {
  return (
    <div>
      <button data-testid="origin">Delete</button>
      {props.confirmLabel
        ? <Confirmer confirmLabel={props.confirmLabel} cancelLabel={props.cancelLabel} errorLabel={props.errorLabel} />
        : <Confirmer />}
    </div>
  );
}
