import { Button, Inline, Stack, Stepper } from "@opentf/afw-ui";

const STEPS = [{ label: "التواريخ" }, { label: "الضيوف" }, { label: "الدفع" }];

export default function Rtl() {
  let step = $state(2);
  return (
    <Stack>
      <Stepper label="الحجز" steps={STEPS} step={step} onStepChange={(n) => { step = n; }} />
      <Inline>
        <Button disabled={step === 1} onclick={() => { step--; }}>رجوع</Button>
        <Button variant="filled" disabled={step > 3} onclick={() => { step++; }}>{step >= 3 ? "إنهاء" : "التالي"}</Button>
      </Inline>
    </Stack>
  );
}
