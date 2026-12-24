import { Field, FileUpload } from "@opentf/afw-ui";

export default function Basic() {
  let files = $state([]);
  return (
    <Field label="Receipts" description="PDF or image.">
      <FileUpload
        name="receipts"
        multiple
        accept="image/*,.pdf"
        maxSize={5_000_000}
        maxFiles={3}
        value={files}
        onValueChange={(f) => { files = f; }}
      />
    </Field>
  );
}
