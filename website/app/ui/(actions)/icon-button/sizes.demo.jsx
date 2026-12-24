import { IconButton } from "@opentf/afw-ui";

const Plus = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
    <path d="M8 3v10M3 8h10" />
  </svg>
);

export default function Sizes() {
  return (
    <>
      <IconButton label="Add, small" size="sm"><Plus /></IconButton>
      <IconButton label="Add, medium"><Plus /></IconButton>
      <IconButton label="Add, large" size="lg"><Plus /></IconButton>
      <IconButton label="Adding" variant="filled" loading><Plus /></IconButton>
    </>
  );
}
