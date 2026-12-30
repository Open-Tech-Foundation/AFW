import { ActionBar, Button, Checkbox, Stack } from "@opentf/afw-ui";

const FILES = ["budget.xlsx", "logo.svg", "notes.md"];

export default function Basic() {
  let picked = $state([]);
  const pick = (file, on) => { picked = on ? [...picked, file] : picked.filter((f) => f !== file); };
  return (
    <>
      <Stack gap="sm">
        {FILES.map((file) => (
          <Checkbox key={file} checked={picked.includes(file)} onCheckedChange={(on) => pick(file, on)}>{file}</Checkbox>
        ))}
      </Stack>
      <ActionBar label="Selected files" floating open={picked.length > 0} start={`${picked.length} selected`}>
        <Button size="sm">Move</Button>
        <Button size="sm" variant="ghost" onclick={() => { picked = []; }}>Clear</Button>
      </ActionBar>
    </>
  );
}
