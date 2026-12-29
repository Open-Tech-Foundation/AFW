// FormSection, FormErrors — a long form in parts, and what is wrong in it.
//
//   <form novalidate onsubmit={form.handleSubmit(save)}>
//     <FormErrors form={form} />
//     <FormSection title="Profile" description="Shown to your team.">
//       <Field label="Name"><TextField {...form.register("name")} /></Field>
//     </FormSection>
//   </form>
//
// FormSection is a <fieldset> named by its title, with the fields beside it where there is room.
// `disabled` turns off every control in it.
//
// FormErrors lists what to fix, each a link to its field, and takes the focus after a submit that
// was refused. With @opentf/afw-form pass `form`: it shows from the first refused submit, and each
// error leaves the list once it is fixed. That form moves the focus to the first wrong field
// itself; `createForm({ focusError: false })` leaves it on the list, better for a long form.
//
// Without it pass `errors`, by the `name` of the field, and nothing while there are none:
//
//   <FormErrors errors={{ email: "Enter an email address", "": "The server is offline" }} />
//
// The key "" is the form as a whole. Show the error at its field as well.

import { uiText } from "../internal/texts.js";
import { Heading } from "./Typography.jsx";

export function FormSection({ title, description, level = 2, layout = "aside", children, classes, ...rest }) {
  const descriptionId = $id();
  return (
    <div class={["afw-ui-form-section", classes?.root]} data-layout={layout}>
      <fieldset {...rest} class={["afw-ui-form-section-set", rest.class]} aria-describedby={description ? descriptionId : undefined}>
        <legend class={["afw-ui-form-section-legend", classes?.legend]}>
          <Heading level={level} size="md" class={["afw-ui-form-section-title", classes?.title]}>{title}</Heading>
        </legend>
        {description ? <p id={descriptionId} class={["afw-ui-form-section-description", classes?.description]}>{description}</p> : null}
        <div class={["afw-ui-form-section-fields", classes?.fields]}>{children}</div>
      </fieldset>
    </div>
  );
}

// { email: "…", people: [{ name: "…" }] } → [["email", "…"], ["people.0.name", "…"]]
function flatten(errors, prefix = "") {
  if (!errors) return [];
  return Object.entries(errors).flatMap(([key, error]) => {
    if (!error) return [];
    return typeof error === "object" ? flatten(error, `${prefix}${key}.`) : [[prefix + key, String(error)]];
  });
}

const CONTROLS = 'input:not([type="hidden"]), select, textarea, button, [tabindex]';
const usable = (el) => !el.disabled && el.getClientRects().length > 0;

// The control for the error at `path`. A part without a control of its own ("stay.start") is
// about the control of the whole ("stay").
function controlFor(scope, path) {
  for (let name = path; name; name = name.slice(0, Math.max(0, name.lastIndexOf(".")))) {
    for (const el of scope.querySelectorAll(`[name="${CSS.escape(name)}"], #${CSS.escape(name)}`)) {
      if (el.matches(CONTROLS) && usable(el)) return el;
      // The name can be on a hidden input or on the frame of several parts.
      const box = el.matches("input") ? el.closest(".afw-ui-field, fieldset, [role=group]") : el;
      const inside = [...(box?.querySelectorAll(CONTROLS) ?? [])].find(usable);
      if (inside) return inside;
    }
  }
  return null;
}

const problemsOf = (form) => [...(form.formError ? [["", String(form.formError)]] : []), ...flatten(form.errors)];

function labelOf(el) {
  const field = el.closest(".afw-ui-field");
  const group = el.closest(".afw-ui-choice-group, .afw-ui-radio-group");
  const label = group?.querySelector("legend") ?? field?.querySelector(".afw-ui-field-label") ?? el.labels?.[0];
  return label?.textContent.trim() || el.getAttribute("aria-label") || "";
}

export function FormErrors({ form, errors, title, level = 2, classes, ...rest }) {
  const box = $ref();
  const titleId = $id();
  let refused = $state(false); // `form` was, and has not been right since
  const problems = () => {
    if (!form) return flatten(errors);
    if (!refused) return [];
    return problemsOf(form);
  };
  const found = $derived(problems());
  let places = $state({}); // by path: the field's label and place, once the page can be read
  const rows = $derived(
    found
      .map(([path, message]) => ({ path, message, ...places[path] }))
      .sort((a, b) => (a.at ?? -1) - (b.at ?? -1)),
  );
  const scope = () => box.closest("form") ?? document;

  $effect(() => {
    const paths = found.map(([path]) => path);
    // After the page has drawn the same change.
    queueMicrotask(() => {
      if (!box?.isConnected) return;
      const all = [...scope().querySelectorAll(CONTROLS)];
      places = Object.fromEntries(
        paths.flatMap((path) => {
          const el = path && controlFor(scope(), path);
          return el ? [[path, { label: labelOf(el), at: all.indexOf(el) }]] : [];
        }),
      );
    });
  });

  const focus = () => queueMicrotask(() => box?.isConnected && box.focus());

  // A form object says when a submit has ended.
  let sending = false;
  $effect(() => {
    const now = Boolean(form?.isSubmitting);
    if (sending && !now && problemsOf(form).length) {
      refused = true;
      focus();
    }
    sending = now;
  });
  $effect(() => {
    if (form && refused && !problemsOf(form).length) refused = false;
  });
  // Without one: the first errors to be there after a submit.
  let asked = $state(false);
  $effect(() => {
    if (!asked || !found.length) return;
    asked = false;
    focus();
  });
  onMount(() => {
    if (form) return;
    const el = box.closest("form");
    const onSubmit = () => setTimeout(() => (asked = true)); // once the app has had its say
    el?.addEventListener("submit", onSubmit);
    return () => el?.removeEventListener("submit", onSubmit);
  });

  const go = (e, path) => {
    e.preventDefault();
    const el = controlFor(scope(), path);
    if (!el) return;
    el.scrollIntoView({ block: "center" }); // its label is above it
    el.focus({ preventScroll: true });
  };

  return (
    <div {...rest} ref={box} role="group" tabindex="-1" aria-labelledby={titleId} hidden={found.length === 0} class={["afw-ui-form-errors", rest.class]}>
      <div id={titleId}>
        <Heading level={level} size="md" class={["afw-ui-form-errors-title", classes?.title]}>{title ?? uiText("thingsToFix", { count: found.length })}</Heading>
      </div>
      <ul class={["afw-ui-form-errors-list", classes?.list]}>
        {rows.map((row) => (
          <li key={row.path} class={["afw-ui-form-errors-item", classes?.item]}>
            {row.at == null ? row.message : (
              <a href={`#${row.path}`} class={["afw-ui-form-errors-link", classes?.link]} onclick={(e) => go(e, row.path)}>
                {row.label ? <span class={["afw-ui-form-errors-label", classes?.label]}>{row.label}: </span> : null}
                {row.message}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
