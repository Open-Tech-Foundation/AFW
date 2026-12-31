import { ActionBar, Button, Checkbox, Stack } from "@opentf/afw-ui";

export default function Basic() {
  let files = $state(["budget.xlsx", "logo.svg", "notes.md"]);
  let picked = $state([]);
  let moved = $state([]);
  const pick = (file, on) => { picked = on ? [...picked, file] : picked.filter((f) => f !== file); };
  const move = () => {
    moved = [...moved, ...picked];
    files = files.filter((f) => !picked.includes(f));
    picked = [];
  };
  return (
    <>
      <Stack gap="sm">
        {files.map((file) => (
          <Checkbox key={file} checked={picked.includes(file)} onCheckedChange={(on) => pick(file, on)}>{file}</Checkbox>
        ))}
      </Stack>
      {moved.length ? <span>Moved to Archive: {moved.join(", ")}</span> : null}
      <ActionBar label="Selected files" floating open={picked.length > 0} start={`${picked.length} selected`}>
        <Button size="sm" onclick={move}>Move</Button>
        <Button size="sm" variant="ghost" onclick={() => { picked = []; }}>Clear</Button>
      </ActionBar>
    </>
  );
}
