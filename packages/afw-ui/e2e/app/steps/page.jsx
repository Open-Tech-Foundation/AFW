import { ContextMenu, ContextMenuTrigger, Field, MenuContent, MenuItem, MenuSub, MenuSubTrigger, OtpField, Stepper } from "@opentf/afw-ui";

const STEPS = [{ label: "Dates", description: "When you stay" }, { label: "Guests" }, { label: "Extras", description: "Breakfast and parking" }, { label: "Payment" }];
const IMPORT = [{ label: "Upload" }, { label: "Match columns", error: "Two columns have no match" }, { label: "Review" }];

export default function StepsPage() {
  let step = $state(2);
  let code = $state("");
  let done = $state("");
  let times = $state(0);
  let chosen = $state("");
  const choose = (what) => () => (chosen = what);
  onMount(() => (window.__afwReady = true));
  return (
    <main style="padding: 24px; display: grid; gap: 24px; grid-template-columns: minmax(0, 1fr)">
      <h1>Steps, codes and context menus</h1>
      <Stepper id="booking" label="Booking" step={step} steps={STEPS} onStepChange={(n) => (step = n)} />
      <Stepper id="free" label="Import" free step={3} steps={IMPORT} onStepChange={() => {}} />
      <Stepper id="upright" label="Import, upright" orientation="vertical" step={2} steps={IMPORT} />
      <form id="code-form">
        <Field label="Code" description="We sent it to your phone.">
          <OtpField class="code" name="code" required value={code} onValueChange={(v) => (code = v)} onComplete={(v) => { done = v; times += 1; }} />
        </Field>
      </form>
      <OtpField id="backup" aria-label="Backup code" length={4} letters />
      <OtpField aria-label="Refused code" length={4} value="1234" error="Try again" />
      <output id="state">{`${step}|${code}|${done}|${times}|${chosen}`}</output>
      <div class="cell">
        <ContextMenu label="Report.pdf">
          <ContextMenuTrigger style="border: 1px solid; padding: 24px">
            <button type="button" id="file" onclick={choose("pressed")}>Report.pdf</button>
            <input id="inside" aria-label="Rename" />
          </ContextMenuTrigger>
          <MenuContent>
            <MenuItem onSelect={choose("open")}>Open</MenuItem>
            <MenuSub>
              <MenuSubTrigger>Copy as</MenuSubTrigger>
              <MenuContent><MenuItem onSelect={choose("name")}>Name</MenuItem></MenuContent>
            </MenuSub>
            <MenuItem>Delete</MenuItem>
          </MenuContent>
        </ContextMenu>
      </div>
      <button type="button" id="outside" style="justify-self: end">Outside</button>
      <div class="cell" style="transform: translate(20px, 10px)">
        <ContextMenu>
          <ContextMenuTrigger><p id="moved" style="padding: 24px">In a transformed parent</p></ContextMenuTrigger>
          <MenuContent><MenuItem>Open</MenuItem></MenuContent>
        </ContextMenu>
      </div>
      <div class="cell">
        <ContextMenu>
          <ContextMenuTrigger id="edge" style="padding: 24px; border: 1px solid">By the edge</ContextMenuTrigger>
          <MenuContent>{["Open", "Rename", "Move", "Share", "Delete"].map((x) => <MenuItem key={x}>{x}</MenuItem>)}</MenuContent>
        </ContextMenu>
      </div>
    </main>
  );
}
