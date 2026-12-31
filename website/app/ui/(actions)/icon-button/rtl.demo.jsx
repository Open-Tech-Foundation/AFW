import { IconButton } from "@opentf/afw-ui";

// An arrow that points along the text is drawn the other way round.
const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Rtl() {
  let page = $state(1);
  return (
    <>
      <IconButton label="السابق" disabled={page === 1} onclick={() => { page -= 1; }}><Icon d="M6 4l4 4-4 4" /></IconButton>
      <span>صفحة {page}</span>
      <IconButton label="التالي" onclick={() => { page += 1; }}><Icon d="M10 4 6 8l4 4" /></IconButton>
    </>
  );
}
