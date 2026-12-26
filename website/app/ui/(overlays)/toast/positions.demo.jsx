import { Button, Field, Select, Toaster, toast } from "@opentf/afw-ui";

export default function Positions() {
  let position = $state("bottom-end");
  return (
    <>
      <Field label="Position">
        <Select value={position} onValueChange={(value) => { position = value; }}>
          <option>top-start</option>
          <option>top-center</option>
          <option>top-end</option>
          <option>bottom-start</option>
          <option>bottom-center</option>
          <option>bottom-end</option>
        </Select>
      </Field>
      <Button onclick={() => { toast("Project saved", { tone: "success", duration: 4000 }); }}>Show a toast</Button>
      <Toaster position={position} />
    </>
  );
}
