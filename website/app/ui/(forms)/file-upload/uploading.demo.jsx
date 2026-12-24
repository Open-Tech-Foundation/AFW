import { Field, FileUpload } from "@opentf/afw-ui";

export default function Uploading() {
  let files = $state([]);
  let states = $state({});
  const set = (file, state) => { states = { ...states, [file.name]: state }; };

  // Stands in for your upload.
  const send = (file, retry = false) => {
    let progress = 0;
    const timer = setInterval(() => {
      progress += 10;
      if (progress < 60 || (retry && progress < 100)) return set(file, { progress });
      clearInterval(timer);
      set(file, retry ? { done: true } : { error: "The connection was lost" });
    }, 150);
  };

  const choose = (next) => {
    for (const file of next) if (!files.includes(file)) send(file);
    files = next;
  };
  return (
    <Field label="Photos">
      <FileUpload
        multiple
        accept="image/*"
        value={files}
        onValueChange={choose}
        status={(file) => states[file.name]}
        onRetry={(file) => { send(file, true); }}
      />
    </Field>
  );
}
