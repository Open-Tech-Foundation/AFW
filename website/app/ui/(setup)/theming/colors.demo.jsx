import { Button, Checkbox, Slider } from "@opentf/afw-ui";

export default function Colors() {
  return (
    <div class="violet">
      <style>{`
        .violet {
          --afw-ui-accent: #6d28d9;
          --afw-ui-accent-edge: #7c3aed;
          --afw-ui-accent-ink: #ffffff;
          display: grid;
          gap: 1rem;
          justify-items: start;
        }
      `}</style>
      <Button variant="filled">Save changes</Button>
      <Checkbox checked>Email me</Checkbox>
      <Slider aria-label="Volume" value={60} />
    </div>
  );
}
