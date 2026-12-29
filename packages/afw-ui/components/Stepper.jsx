// Stepper — where someone is in a task of several steps.
//
//   <Stepper label="Booking" step={step} onStepChange={(n) => (step = n)}
//     steps={[{ label: "Dates" }, { label: "Guests", description: "Up to 6" }, { label: "Payment" }]} />
//
// `step` counts from 1, like `page` of Pagination; one past the last means all are done. With
// `onStepChange` the finished steps are buttons that go back; `free` makes every step one.
// A step with an `error` says so, and one with `skipped` was passed over. The steps' content is the app's own: show it for `step`.
//
// An ordered list with `aria-current="step"`. Where the labels have no room side by side, the
// numbers stay and only the current step's label shows, below them.

import { uiText } from "../internal/texts.js";
import { VisuallyHidden } from "./Button.jsx";

export function Stepper({ steps = [], step = 1, label, orientation = "horizontal", free = false, onStepChange, classes, ...rest }) {
  const state = (i) => (i + 1 === step ? "current" : steps[i].skipped ? "skipped" : i + 1 < step ? "done" : "todo");
  // The current step stays a button: going back to one must not take the focus with it.
  const open = (i) => Boolean(onStepChange) && (free || i + 1 <= step);
  const now = $derived(steps[step - 1]);
  return (
    <div {...rest} class={["afw-ui-stepper", rest.class]} data-orientation={orientation}>
      <ol class={["afw-ui-stepper-list", classes?.list]} aria-label={label}>
        {steps.map((s, i) => (
          <li key={i} class={["afw-ui-step", classes?.step]} data-state={state(i)} data-error={s.error ? "" : undefined} aria-current={state(i) === "current" ? "step" : undefined}>
            {open(i) ? (
              <button type="button" class={["afw-ui-step-body", classes?.body]} onclick={() => i + 1 !== step && onStepChange(i + 1)}>
                <StepFace classes={classes} step={s} number={i + 1} state={state(i)} />
              </button>
            ) : (
              <div class={["afw-ui-step-body", classes?.body]}>
                <StepFace classes={classes} step={s} number={i + 1} state={state(i)} />
              </div>
            )}
          </li>
        ))}
      </ol>
      {now && orientation !== "vertical" ? (
        <div class={["afw-ui-stepper-now", classes?.now]} aria-hidden="true">
          <span class={["afw-ui-step-label", classes?.label]}>{now.label}</span>
          {now.error || now.description ? <span class={["afw-ui-step-note", classes?.note]} data-error={now.error ? "" : undefined}>{now.error || now.description}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function StepFace({ step, number, state, classes }) {
  return (
    <>
      <span class={["afw-ui-step-marker", classes?.marker]} aria-hidden="true">
        {step.error ? "!" : state === "done" ? (
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3.5 8.5l3 3 6-7" />
          </svg>
        ) : state === "skipped" ? (
          <svg class={["afw-ui-step-skip", classes?.skip]} viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 4l4 4-4 4M8.5 4l4 4-4 4" />
          </svg>
        ) : number}
      </span>
      <span class={["afw-ui-step-text", classes?.text]}>
        <span class={["afw-ui-step-label", classes?.label]}>{step.label}</span>
        {state === "done" && !step.error ? <VisuallyHidden>{uiText("stepCompleted")}</VisuallyHidden> : null}
        {state === "skipped" && !step.error ? <VisuallyHidden>{uiText("stepSkipped")}</VisuallyHidden> : null}
        {step.error || step.description ? <span class={["afw-ui-step-note", classes?.note]} data-error={step.error ? "" : undefined}>{step.error || step.description}</span> : null}
      </span>
    </>
  );
}
