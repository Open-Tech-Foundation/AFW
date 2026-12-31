import { Button, IconButton, Tooltip } from "@opentf/afw-ui";

export default function Basic() {
  let last = $state(null);
  return (
    <>
      <Tooltip content="Copies the share link">
        <Button onclick={() => { last = "Link copied"; }}>Share</Button>
      </Tooltip>
      <Tooltip content="Add a project">
        <IconButton label="Add a project" variant="filled" onclick={() => { last = "Project added"; }}>
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <path d="M8 3v10M3 8h10" />
          </svg>
        </IconButton>
      </Tooltip>
      {last ? <span>{last}</span> : null}
    </>
  );
}
