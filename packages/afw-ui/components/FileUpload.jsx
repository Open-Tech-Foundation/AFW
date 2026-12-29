// FileUpload — choose files by clicking, dropping or the keyboard, and see what was chosen.
//
//   <Field label="Receipts" description="PDF or image.">
//     <FileUpload name="receipts" multiple accept="image/*,.pdf" maxSize={5_000_000} maxFiles={3}
//       value={files} onValueChange={(f) => (files = f)} />
//   </Field>
//
//   // your app uploads; the list shows how it goes
//   <FileUpload value={files} onValueChange={upload} status={(file) => state.get(file)} onRetry={send} />
//
// - The native file input covers the drop area, so a click, a tap, Enter, a screen reader and
//   `required` work as on any file input, and a form submits the files under `name`.
// - With `multiple`, choosing again adds to the list; without, it replaces the file.
// - `accept`, `maxSize` (bytes) and `maxFiles` are checked for dropped files too. What doesn't
//   pass is listed with the reason, and given to `onReject`. Check again on your server.
// - `status(file)` returns `{ progress }` (0–100, or `true` for unknown), `{ error }`,
//   `{ done: true }` or nothing. Errors and finished uploads are announced.
// - A file dropped beside the area is ignored; the browser would leave the page to open it.

import { router } from "@opentf/afw";
import { given, inputHandler, left, problemOf } from "../internal/binding.js";
import { announce } from "../internal/announce.js";
import { accepts, formatSize } from "../internal/files.js";
import { uiText } from "../internal/texts.js";
import { describe, FieldContext } from "./Field.jsx";
import { Progress } from "./Status.jsx";

const texts = () => ({
  prompt: (multiple) => uiText(multiple ? "dropFiles" : "dropFile"),
  drop: uiText("dropToAdd"),
  limits: ({ maxSize: size, maxFiles: count }) =>
    count && size ? uiText("filesAndSizeLimit", { count, size }) : count ? uiText("filesLimit", { count }) : size ? uiText("sizeLimit", { size }) : "",
  files: uiText("chosenFiles"),
  added: (count) => uiText("filesAdded", { count }),
  removed: (name) => uiText("itemRemoved", { name }),
  remove: (name) => uiText("removeItem", { name }),
  uploading: (name) => uiText("uploading", { name }),
  uploaded: uiText("uploaded"),
  retry: uiText("retry"),
  type: uiText("fileTypeRefused"),
  size: (size) => uiText("fileTooLarge", { size }),
  count: (count) => uiText("tooManyFiles", { count }),
  folder: uiText("folderRefused"),
});

const ids = new WeakMap();
let last = 0;
const idOf = (file) => {
  if (!ids.has(file)) ids.set(file, ++last);
  return ids.get(file);
};
const same = (a, b) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
const hasFiles = (e) => Boolean(e.dataTransfer?.types?.includes("Files"));
const locale = () => router.locale || "en";

// The picture itself, or the file's extension.
function FileThumb({ file, classes }) {
  let url = $state(null);
  onMount(() => {
    if (!/^image\//.test(file.type)) return;
    const made = URL.createObjectURL(file);
    url = made;
    return () => URL.revokeObjectURL(made);
  });
  const ext = $derived(/\.([^.]{1,4})$/.exec(file.name)?.[1] ?? "");
  return (
    <span class={["afw-ui-upload-thumb", classes?.thumb]} aria-hidden="true">
      {url ? <img src={url} alt="" decoding="async" onerror={() => (url = null)} /> : ext}
    </span>
  );
}

export function FileUpload({
  value,
  onValueChange,
  onReject,
  accept,
  multiple = false,
  maxSize,
  maxFiles,
  status,
  onRetry,
  disabled = false,
  labels,
  oninput,
  onblur,
  error,
  isTouched,
  checked,
  classes,
  ...rest
}) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const ownId = $id();
  const hintId = $id();
  const root = $ref();
  const input = $ref();
  const text = $derived({ ...texts(), ...labels });
  let internal = $state([]);
  let rejected = $state([]);
  let dragging = $state(false);
  const files = $derived(given(value, isTouched) ?? (isTouched ? [] : internal));
  const most = $derived(multiple ? (maxFiles ?? Infinity) : 1);
  const hint = $derived(text.limits({ maxSize: maxSize ? formatSize(maxSize, locale()) : null, maxFiles: multiple ? maxFiles : null }));
  const stateOf = (file) => status?.(file) ?? {};

  const setFiles = (next) => {
    internal = next;
    onValueChange?.(next);
  };

  const add = (incoming, folders = new Set()) => {
    const taken = [];
    const refused = [];
    const kept = multiple ? files : [];
    for (const file of incoming) {
      if ([...kept, ...taken].some((f) => same(f, file))) continue;
      const reason = folders.has(file)
        ? "folder"
        : !accepts(file, accept)
          ? "type"
          : maxSize && file.size > maxSize
            ? "size"
            : kept.length + taken.length >= most
              ? "count"
              : null;
      if (reason) refused.push({ file, reason });
      else taken.push(file);
    }
    rejected = refused;
    if (taken.length) setFiles([...kept, ...taken]);
    else sync(files); // the picker has put its own choice in the input
    announce([taken.length ? text.added(taken.length) : "", ...refused.map((r) => `${r.file.name}: ${why(r)}`)].filter(Boolean).join(". "));
    if (refused.length) onReject?.(refused);
  };
  const why = ({ reason }) => (reason === "size" ? text.size(formatSize(maxSize, locale())) : reason === "count" ? text.count(most) : text[reason]);

  const remove = (file) => {
    const at = files.indexOf(file);
    const buttons = [...root.querySelectorAll(".afw-ui-upload-remove")];
    const next = buttons[at + 1] ?? buttons[at - 1] ?? input; // this button goes away: keep the focus here
    next.focus();
    rejected = [];
    setFiles(files.filter((f) => f !== file));
    announce(text.removed(file.name));
  };

  // The input holds the same files as the list, for the form and for `required`.
  const sync = (list) => {
    if (typeof DataTransfer !== "function" || !input) return;
    const now = [...(input.files ?? [])];
    if (now.length === list.length && now.every((f, i) => same(f, list[i]))) return;
    const data = new DataTransfer();
    for (const file of list) data.items.add(file);
    input.files = data.files;
  };
  let ready = $state(false);
  $effect(() => {
    if (ready) sync(files);
  });

  onMount(() => {
    // Chosen before the page was ready.
    const early = [...(input.files ?? [])];
    ready = true;
    if (early.length && !files.length) add(early);

    const reset = () => {
      rejected = [];
      setFiles([]);
    };
    const form = input.form;
    form?.addEventListener("reset", reset);
    const guard = (e) => {
      if (!hasFiles(e) || e.defaultPrevented || e.target.closest?.("input, textarea, [contenteditable]")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "none";
    };
    addEventListener("dragover", guard);
    addEventListener("drop", guard);
    return () => {
      form?.removeEventListener("reset", reset);
      removeEventListener("dragover", guard);
      removeEventListener("drop", guard);
    };
  });

  // Say when an upload ends; its progress is there to be read.
  const told = new Map();
  $effect(() => {
    for (const file of files) {
      const { error, done } = stateOf(file);
      const now = error ? String(error) : done ? text.uploaded : "";
      if (now && told.get(file) !== now) announce(`${file.name}: ${now}`);
      told.set(file, now);
    }
  });

  const onDragOver = (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = disabled ? "none" : "copy";
    dragging = !disabled;
  };
  const onDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) dragging = false;
  };
  const onDrop = (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragging = false;
    if (disabled) return;
    const list = [...e.dataTransfer.files];
    const items = [...e.dataTransfer.items].filter((i) => i.kind === "file");
    add(list, new Set(list.filter((_, i) => items[i]?.webkitGetAsEntry?.()?.isDirectory)));
  };

  return (
    <div ref={root} class={["afw-ui-upload", classes?.root]}>
      <div class={["afw-ui-upload-drop", classes?.drop]} data-dragging={dragging ? "" : undefined} data-disabled={disabled ? "" : undefined} ondragenter={onDragOver} ondragover={onDragOver} ondragleave={onDragLeave} ondrop={onDrop}>
        <svg class={["afw-ui-upload-icon", classes?.icon]} viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 15V4M8 8l4-4 4 4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
        <span class={["afw-ui-upload-prompt", classes?.prompt]} aria-hidden="true">{dragging ? text.drop : text.prompt(multiple)}</span>
        {hint ? <span id={hintId} class={["afw-ui-upload-hint", classes?.hint]}>{hint}</span> : null}
        <input
          {...rest}
          ref={input}
          type="file"
          id={field?.controlId ?? rest.id ?? ownId}
          class={["afw-ui-upload-input", rest.class]}
          title=""
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          aria-describedby={[hint ? hintId : null, describe(field, null, rest["aria-describedby"])].filter(Boolean).join(" ") || undefined}
          aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
          required={field?.required() || "required" in rest || undefined}
          oninput={(e) => inputHandler(oninput, isTouched, onValueChange)?.(e)}
          onblur={(e) => {
            // The file dialog takes the window's focus, not the input's: nobody has left yet.
            if (document.activeElement !== e.currentTarget) left(onblur, isTouched)(e);
          }}
          onchange={(e) => {
            if (e.currentTarget.files?.length) add([...e.currentTarget.files]);
            else sync(files);
          }}
        />
      </div>
      {rejected.length ? (
        <ul class={["afw-ui-upload-rejected", classes?.rejected]} role="list">
          {rejected.map((r) => (
            <li key={idOf(r.file)} class={["afw-ui-field-error", classes?.error]}>{r.file.name}: {why(r)}</li>
          ))}
        </ul>
      ) : null}
      {files.length ? (
        <ul class={["afw-ui-upload-files", classes?.files]} role="list" aria-label={text.files}>
          {files.map((file) => (
            <li key={idOf(file)} class={["afw-ui-upload-file", classes?.file]} data-error={stateOf(file).error ? "" : undefined}>
              <FileThumb classes={classes} file={file} />
              <div class={["afw-ui-upload-info", classes?.info]}>
                <span class={["afw-ui-upload-name", classes?.name]} title={file.name}>{file.name}</span>
                <span class={["afw-ui-upload-meta", classes?.meta]}>
                  {stateOf(file).error ? (
                    <span class={["afw-ui-field-error", classes?.error]}>{stateOf(file).error}</span>
                  ) : (
                    <span>{formatSize(file.size, locale())}{stateOf(file).done ? <span class={["afw-ui-upload-done", classes?.done]}> {text.uploaded}</span> : null}</span>
                  )}
                  {stateOf(file).error && onRetry ? (
                    <button type="button" class={["afw-ui-upload-retry", classes?.retry]} aria-label={`${text.retry}: ${file.name}`} onclick={() => onRetry(file)}>{text.retry}</button>
                  ) : null}
                </span>
                {stateOf(file).progress != null && !stateOf(file).error && !stateOf(file).done ? (
                  <Progress size="sm" hideLabel label={text.uploading(file.name)} value={stateOf(file).progress === true ? undefined : stateOf(file).progress} />
                ) : null}
              </div>
              <button type="button" class={["afw-ui-upload-remove", classes?.remove]} aria-label={text.remove(file.name)} disabled={disabled} onclick={() => remove(file)}>
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
