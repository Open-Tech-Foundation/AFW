import { Button, Inline, Stack, Stepper } from "@opentf/afw-ui";

const STEPS = [{ label: "Dates" }, { label: "Guests" }, { label: "Payment" }];

export default function Basic() {
  let step = $state(2);
  return (
    <Stack>
      <Stepper label="Booking" steps={STEPS} step={step} onStepChange={(n) => { step = n; }} />
      <Inline>
        <Button disabled={step === 1} onclick={() => { step--; }}>Back</Button>
        <Button variant="filled" disabled={step > 3} onclick={() => { step++; }}>{step >= 3 ? "Finish" : "Next"}</Button>
      </Inline>
    </Stack>
  );
}
