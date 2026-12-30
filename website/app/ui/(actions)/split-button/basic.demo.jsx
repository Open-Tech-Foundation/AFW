import { MenuItem, SplitButton } from "@opentf/afw-ui";

export default function Basic() {
  let last = $state("nothing yet");
  return (
    <>
      <SplitButton
        variant="filled"
        menuLabel="More ways to save"
        onSelect={() => { last = "Save"; }}
        menu={
          <>
            <MenuItem onSelect={() => { last = "Save as"; }}>Save as…</MenuItem>
            <MenuItem onSelect={() => { last = "Save a copy"; }}>Save a copy</MenuItem>
          </>
        }
      >
        Save
      </SplitButton>
      <span>Chosen: {last}</span>
    </>
  );
}
