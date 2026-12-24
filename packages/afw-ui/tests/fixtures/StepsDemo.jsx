import { ContextMenu, ContextMenuTrigger } from "../../components/ContextMenu.jsx";
import { Field } from "../../components/Field.jsx";
import { MenuContent, MenuItem } from "../../components/Menu.jsx";
import { OtpField } from "../../components/OtpField.jsx";
import { Stepper } from "../../components/Stepper.jsx";

const STEPS = [{ label: "Dates", description: "When" }, { label: "Guests", error: "Too many" }, { label: "Payment" }];

export function Steps({ step = 2, free = false, onStepChange }) {
  return <Stepper label="Booking" step={step} steps={STEPS} free={free} onStepChange={onStepChange} />;
}

export function Codes({ onComplete }) {
  let code = $state("");
  return (
    <div>
      <Field label="Code" error={code === "000000" ? "Wrong" : undefined}><OtpField name="code" value={code} onValueChange={(v) => (code = v)} onComplete={onComplete} /></Field>
      <OtpField aria-label="Backup" length={4} letters autocomplete="off" />
      <output data-testid="code">{code}</output>
      <button type="button" onclick={() => (code = "")}>Clear</button>
    </div>
  );
}

export function Files({ onOpen }) {
  return (
    <ContextMenu>
      <ContextMenuTrigger data-testid="file"><button type="button">Report</button><input aria-label="Name" /></ContextMenuTrigger>
      <MenuContent><MenuItem onSelect={onOpen}>Open</MenuItem></MenuContent>
    </ContextMenu>
  );
}
