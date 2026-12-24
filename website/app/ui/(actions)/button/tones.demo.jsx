import { Button } from "@opentf/afw-ui";

const TONES = ["Neutral", "Accent", "Info", "Success", "Warning", "Danger"];

export default function Tones() {
  let variant = $state("filled");
  return (
    <>
      {TONES.map((tone) => <Button key={tone} variant={variant} tone={tone.toLowerCase()}>{tone}</Button>)}
      <Button variant="link" onclick={() => (variant = variant === "filled" ? "soft" : "filled")}>
        Show them {variant === "filled" ? "soft" : "filled"}
      </Button>
    </>
  );
}
