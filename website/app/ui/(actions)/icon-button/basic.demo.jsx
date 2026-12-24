import { IconButton } from "@opentf/afw-ui";

function Icon({ d }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function Basic() {
  return (
    <>
      <IconButton label="Add"><Icon d="M8 3v10M3 8h10" /></IconButton>
      <IconButton label="Close" variant="ghost"><Icon d="M4 4l8 8M12 4l-8 8" /></IconButton>
    </>
  );
}
