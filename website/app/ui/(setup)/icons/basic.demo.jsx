import { Button, IconButton } from "@opentf/afw-ui";

export default function Basic() {
  let last = $state("nothing yet");
  return (
    <>
      <IconButton label="Search" onclick={() => { last = "Search"; }}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.34-4.34" />
        </svg>
      </IconButton>
      <Button variant="filled" onclick={() => { last = "New project"; }}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 12h14M12 5v14" />
        </svg>
        New project
      </Button>
      <span>Last click: {last}</span>
    </>
  );
}
