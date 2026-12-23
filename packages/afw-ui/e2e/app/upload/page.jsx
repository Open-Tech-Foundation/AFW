// FileUpload with real files: chosen, dropped, removed, submitted.
import { Field, FileUpload } from "@opentf/afw-ui";

export default function Upload() {
  onMount(() => {
    window.__afwReady = true;
  });
  let files = $state([]);
  let states = $state({});
  return (
    <main style="padding: 24px; display: grid; gap: 16px; max-width: 420px">
      <h1>Files</h1>
      <form id="up" style="display: grid; gap: 16px">
        <Field label="Files" description="Images or JSON." required>
          <FileUpload name="docs" multiple accept="image/*,.json,.md" maxSize={1_000_000} maxFiles={3} value={files} onValueChange={(f) => (files = f)} status={(f) => states[f.name]} onRetry={() => (states = {})} />
        </Field>
        <Field label="One"><FileUpload /></Field>
        <Field label="Off"><FileUpload disabled /></Field>
        <button id="reset" type="reset">Reset</button>
      </form>
      <button id="run" onclick={() => (states = { "README.md": { progress: 45 }, "package.json": { error: "No connection" } })}>Upload</button>
      <output id="state">{files.map((f) => f.name).join()}</output>
      <p id="beside">Beside</p>
    </main>
  );
}
