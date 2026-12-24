import { Button } from "@opentf/afw-ui";

export default function Basic() {
  let saved = $state(0);
  return (
    <>
      <Button variant="filled" onclick={() => saved++}>Save changes</Button>
      <Button variant="outline" onclick={() => (saved = 0)}>Reset</Button>
      <span>Saves: {saved}</span>
    </>
  );
}
