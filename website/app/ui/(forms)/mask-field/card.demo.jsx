import { Badge, Field, Grid, MaskField } from "@opentf/afw-ui";

const BRANDS = [
  { name: "Visa", starts: /^4/ },
  { name: "Mastercard", starts: /^(5[1-5]|2[2-7])/ },
  { name: "Amex", starts: /^3[47]/, mask: "9999 999999 99999", code: "9999" },
];

export default function Card() {
  let number = $state("");
  let digits = $state("");
  const brand = $derived(BRANDS.find((b) => b.starts.test(digits)));
  return (
    <>
      <Field label="Card number" description="Try one that starts with 4, 5 or 34.">
        <MaskField
          mask={brand?.mask ?? "9999 9999 9999 9999"}
          inputmode="numeric"
          autocomplete="cc-number"
          value={number}
          onValueChange={(v, typed) => { number = v; digits = typed; }}
        />
      </Field>
      <div><Badge tone={brand ? "accent" : "neutral"}>{brand ? brand.name : "Any card"}</Badge></div>
      <Grid min="8rem">
        <Field label="Expires" description="Month and year."><MaskField mask="99/99" inputmode="numeric" autocomplete="cc-exp" /></Field>
        <Field label="Security code" description={brand?.code ? "Four digits on the front." : "Three digits on the back."}>
          <MaskField mask={brand?.code ?? "999"} inputmode="numeric" autocomplete="cc-csc" />
        </Field>
      </Grid>
    </>
  );
}
