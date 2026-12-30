import { Button, ButtonGroup, IconButton } from "@opentf/afw-ui";

export default function Basic() {
  let zoom = $state(100);
  return (
    <>
      <ButtonGroup label="Zoom">
        <IconButton label="Zoom out" disabled={zoom <= 50} onclick={() => { zoom -= 10; }}>−</IconButton>
        <Button onclick={() => { zoom = 100; }}>{zoom}%</Button>
        <IconButton label="Zoom in" disabled={zoom >= 200} onclick={() => { zoom += 10; }}>+</IconButton>
      </ButtonGroup>
      <ButtonGroup label="History">
        <Button variant="soft">Undo</Button>
        <Button variant="soft">Redo</Button>
      </ButtonGroup>
    </>
  );
}
