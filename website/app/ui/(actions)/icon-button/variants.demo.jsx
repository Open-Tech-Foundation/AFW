import { IconButton } from "@opentf/afw-ui";

const Plus = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
    <path d="M8 3v10M3 8h10" />
  </svg>
);

export default function Variants() {
  return (
    <>
      <IconButton label="Add, filled" variant="filled"><Plus /></IconButton>
      <IconButton label="Add, soft" variant="soft"><Plus /></IconButton>
      <IconButton label="Add, outline" variant="outline"><Plus /></IconButton>
      <IconButton label="Add, ghost" variant="ghost"><Plus /></IconButton>
      <IconButton label="Add, success" variant="soft" tone="success"><Plus /></IconButton>
      <IconButton label="Add, danger" variant="soft" tone="danger"><Plus /></IconButton>
    </>
  );
}
