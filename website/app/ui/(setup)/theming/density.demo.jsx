import { Button, Inline, Stack, TextField } from "@opentf/afw-ui";

export default function Density() {
  return (
    <Stack gap="lg">
      {["compact", "comfortable", "spacious"].map((density) => (
        <div key={density} data-density={density}>
          <Inline>
            <TextField aria-label={`${density} field`} value={density} />
            <Button variant="filled">Save</Button>
          </Inline>
        </div>
      ))}
    </Stack>
  );
}
