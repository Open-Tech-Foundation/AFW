import { FileUpload } from "../../components/FileUpload.jsx";
import { Field } from "../../components/Field.jsx";

export function Upload(props) {
  let files = $state([]);
  let states = $state({});
  return (
    <form data-testid="form">
      <Field label="Receipts" description="PDF or image." required>
        <FileUpload name="receipts" multiple={props.multiple ?? true} accept="image/*,.pdf" maxSize={2000} maxFiles={2} value={files} status={(f) => states[f.name]}
          onValueChange={(f) => (files = f)} onReject={(r) => props.log?.(r.map((x) => `${x.file.name} ${x.reason}`))} onRetry={(f) => props.log?.(`retry ${f.name}`)} />
      </Field>
      <button type="button" data-testid="going" onclick={() => (states = { "a.pdf": { progress: 40 } })}>going</button>
      <button type="button" data-testid="fail" onclick={() => (states = { "a.pdf": { error: "No connection" } })}>fail</button>
      <button type="button" data-testid="done" onclick={() => (states = { "a.pdf": { done: true } })}>done</button>
      <output data-testid="names">{files.map((f) => f.name).join()}</output>
    </form>
  );
}
