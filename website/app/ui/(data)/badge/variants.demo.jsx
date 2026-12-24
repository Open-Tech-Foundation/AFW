import { Badge, Inline, Stack } from "@opentf/afw-ui";

const TONES = ["Neutral", "Accent", "Info", "Success", "Warning", "Danger"];

export default function Variants() {
  return (
    <Stack>
      {["soft", "filled", "outline"].map((variant) => (
        <Inline key={variant}>
          {TONES.map((tone) => <Badge key={tone} variant={variant} tone={tone.toLowerCase()}>{tone}</Badge>)}
        </Inline>
      ))}
    </Stack>
  );
}
