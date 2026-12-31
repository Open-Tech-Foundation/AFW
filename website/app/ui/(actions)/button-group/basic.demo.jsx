import { Button, ButtonGroup, IconButton } from "@opentf/afw-ui";

export default function Basic() {
  let zooms = $state([100]); // every zoom so far, for Undo and Redo
  let at = $state(0);
  const zoom = $derived(zooms[at]);
  const setZoom = (next) => {
    if (next === zoom) return;
    zooms = [...zooms.slice(0, at + 1), next];
    at += 1;
  };
  return (
    <>
      <ButtonGroup label="Zoom">
        <IconButton label="Zoom out" disabled={zoom <= 50} onclick={() => setZoom(zoom - 10)}>−</IconButton>
        <Button onclick={() => setZoom(100)}>{zoom}%</Button>
        <IconButton label="Zoom in" disabled={zoom >= 200} onclick={() => setZoom(zoom + 10)}>+</IconButton>
      </ButtonGroup>
      <ButtonGroup label="History">
        <Button variant="soft" disabled={at === 0} onclick={() => { at -= 1; }}>Undo</Button>
        <Button variant="soft" disabled={at === zooms.length - 1} onclick={() => { at += 1; }}>Redo</Button>
      </ButtonGroup>
    </>
  );
}
