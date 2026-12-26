import {
  signal,
  computed,
  effect,
  batch,
  untracked,
  getCurrentInstance,
  reactive,
  toRawValue,
  snapshot,
} from "@opentf/afw";

export { signal, computed, batch, effect, untracked, reactive, getCurrentInstance };

import { clone, isEqual as isEql } from "@opentf/std";

/**
 * Path-based reactive forms engine for AFW.
 *
 * The form's values/errors/touched/changed trees are `reactive()` stores
 * (@opentf/afw), so `form.values.user.name` and `form.errors.email` are read
 * directly in JSX with fine-grained reactivity — no provider object, no bespoke
 * proxy. The engine layers field registration, validation modes, and submit
 * orchestration on top.
 */

const INST_FORMS_REGISTRY = new WeakMap();

export function createForm(options = {}) {
  // Scope the form to the mounting component so re-entrant `createForm` calls
  // (e.g. the component body running again) return the same instance. Outside a
  // component (module scope, tests) there is no instance — just build one.
  const inst = getCurrentInstance();
  if (!inst) return _createForm(options);

  let entry = INST_FORMS_REGISTRY.get(inst);
  if (!entry) INST_FORMS_REGISTRY.set(inst, (entry = { forms: new Map(), calls: 0, counting: false }));
  const { forms } = entry;

  // Without a `key`, a form is identified by its call position in the component
  // body: the first `createForm` is `#0`, the next `#1`, … The count restarts once
  // the body finishes (a microtask later), so a remount of the same host gets the
  // same forms back, while two forms in one body never share state — even with
  // identical (or no) initial values.
  if (!entry.counting) {
    entry.counting = true;
    queueMicrotask(() => {
      entry.calls = 0;
      entry.counting = false;
    });
  }
  const position = entry.calls++;
  const key = options.key != null ? `key:${options.key}` : `#${position}`;
  if (forms.has(key)) {
    const form = forms.get(key);
    form._updateConfig?.(options.mode, options.reValidateMode);
    return form;
  }
  const form = _createForm(options);
  forms.set(key, form);
  return form;
}

function _createForm(options = {}) {
  let initialValues = clone(options.initialValues || {});

  const valuesStore = reactive(clone(initialValues));
  const errorsStore = reactive({});
  // touched mirrors the value tree with `false` leaves, so a field reads `false`
  // (not undefined) before it is ever blurred. `changed` is filled by the
  // creation effect below (top-level booleans vs. initial values).
  const touchedStore = reactive(mirrorLeaves(initialValues, false));
  const changedStore = reactive({});

  const modeSig = signal(options.mode);
  const reValidateModeSig = signal(options.reValidateMode);
  const isSubmittingSig = signal(false);
  const isValidatingSig = signal(false);
  const isSubmittedSig = signal(false);
  const submitCountSig = signal(0);
  // The error of the form as a whole ("Passwords do not match"), kept apart from the fields'.
  const formErrorSig = signal(undefined);

  const normMode = (m) =>
    ((m && typeof m === "object" && "value" in m ? m.value : m) || "onBlur");
  const normReValidate = (m) =>
    ((m && typeof m === "object" && "value" in m ? m.value : m) || "onChange");

  const check = checkerOf(options);

  // --- path helpers: walk the reactive store so reads subscribe & writes notify
  function readPath(store, path) {
    if (!path) return store;
    let node = store;
    for (const p of path.split(".")) {
      // Not into text: "Add one".0 is no error of the first item.
      if (node == null || typeof node !== "object") return undefined;
      node = node[p];
    }
    return node;
  }

  function writePath(store, path, value) {
    const parts = path.split(".");
    let node = store;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      let next = node[p];
      if (next == null || typeof next !== "object") {
        node[p] = {};
        next = node[p];
      }
      node = next;
    }
    node[parts[parts.length - 1]] = value;
  }

  function deletePath(store, path) {
    const parts = path.split(".");
    let node = store;
    for (let i = 0; i < parts.length - 1; i++) {
      node = node[parts[i]];
      if (node == null || typeof node !== "object") return;
    }
    delete node[parts[parts.length - 1]];
  }

  // Reconcile a reactive store in place to match a plain object, touching only
  // the leaves that actually differ (fine-grained — no wholesale replace).
  function syncStore(store, next) {
    next = next || {};
    const raw = toRawValue(store);
    for (const k of Object.keys(raw)) {
      if (!(k in next)) delete store[k];
    }
    for (const k of Object.keys(next)) {
      const nv = next[k];
      const cur = raw[k];
      // A list of another length is replaced: deleting its items would leave holes.
      const sameShape = !Array.isArray(nv) || (Array.isArray(cur) && cur.length === nv.length);
      if (sameShape && nv && typeof nv === "object" && cur && typeof cur === "object") {
        syncStore(store[k], nv);
      } else if (!isEql(cur, nv)) {
        store[k] = nv;
      }
    }
  }

  // --- validation
  const hasErrors = () => !!formErrorSig.peek() || hasTruthy(toRawValue(errorsStore));

  // `own` leaves the errors of a list's items alone: only the list's own one goes or changes.
  function applyErrors({ fields, form }, fieldPath, own = false) {
    batch(() => {
      if (fieldPath) {
        let fieldErr = readRaw(fields, fieldPath);
        if (own) {
          const shown = readRaw(toRawValue(errorsStore), fieldPath);
          if (typeof shown !== "string") fieldErr = shown;
          else if (typeof fieldErr !== "string") fieldErr = undefined;
        }
        if (fieldErr) writePath(errorsStore, fieldPath, fieldErr);
        else deletePath(errorsStore, fieldPath);
        // The rest of the form may not be filled in yet: its error goes or changes here, but
        // only a check of the whole form brings it up.
        if (formErrorSig.peek()) formErrorSig.value = form;
      } else {
        syncStore(errorsStore, fields);
        formErrorSig.value = form;
      }
    });
  }

  // The checks under way: waiting for the typing to pause, or for an async validator. One is
  // cancelled once its result would be out of date: its field was edited, or a new check
  // covers it, being of the same field, of a parent of it, or of the whole form ("").
  // Checks of other fields leave it alone.
  const runs = new Set();
  const updateIsValidating = () => {
    isValidatingSig.value = [...runs].some((run) => run.waiting);
  };
  function endRun(run) {
    runs.delete(run);
    if (run.waiting) updateIsValidating();
  }
  function cancelRuns(path) {
    for (const run of runs) {
      // A submit waits for its own check, whatever happens meanwhile.
      if (run.always || (path && run.path !== path && !run.path.startsWith(`${path}.`))) continue;
      clearTimeout(run.timer);
      run.cancelled = true;
      run.controller?.abort();
      endRun(run);
    }
  }

  // Resolves to what the check found, or to nothing when it was cancelled.
  function runValidation(path = "", { always = false, own = false } = {}) {
    if (!check) return NO_ERRORS;
    cancelRuns(path);
    const run = { path, always };
    const found = check(snapshot(valuesStore), {
      path,
      // Made when a validator asks for it: most are synchronous.
      get signal() {
        run.controller ??= new AbortController();
        if (run.cancelled) run.controller.abort();
        return run.controller.signal;
      },
    });
    if (typeof found?.then !== "function") {
      applyErrors(found, path, own);
      return found;
    }
    run.waiting = true;
    runs.add(run);
    updateIsValidating();
    return found.then(
      (result) => {
        if (run.cancelled) return;
        applyErrors(result, path, own);
        endRun(run);
        return result;
      },
      (error) => {
        if (run.cancelled) return; // such as the AbortError of its own signal
        endRun(run);
        throw error;
      },
    );
  }

  // A check after an edit: with `debounce`, once there was none for that long.
  function runAfterEdit(path) {
    if (!(options.debounce > 0)) return runValidation(path);
    cancelRuns(path);
    const run = { path };
    run.timer = setTimeout(() => {
      runs.delete(run);
      runValidation(path);
    }, options.debounce);
    runs.add(run);
  }

  // --- changed tracking: per top-level key, deep-compared to initial values.
  function recomputeChanged() {
    const v = toRawValue(valuesStore);
    const keys = new Set([...Object.keys(v), ...Object.keys(initialValues)]);
    for (const k of keys) {
      const ch = !isEql(v[k], initialValues[k]);
      if (toRawValue(changedStore)[k] !== ch) changedStore[k] = ch;
    }
  }

  // One effect observes every value change and (a) recomputes `changed`, and
  // (b) in onChange mode, revalidates — covering inputs, direct assignment, and
  // array mutation alike. Writes are untracked so it never depends on its own
  // output. Validates once on creation, satisfying onChange's "validate on init".
  let created = false;
  effect(() => {
    deepTrack(valuesStore);
    const mode = normMode(modeSig.value);
    untracked(() => {
      recomputeChanged();
      if (mode === "onChange") created ? runAfterEdit("") : runValidation();
    });
  });
  created = true;

  // --- field registration
  function updateValue(path, val) {
    writePath(valuesStore, path, val);
    if (!check) {
      // Nothing will check the field again, so the edit answers an error from `setError`.
      if (hasErrors()) applyErrors(NO_ERRORS, path);
      return;
    }
    const mode = normMode(modeSig.peek());
    if (mode === "onChange") return; // the effect above revalidates
    if (hasErrors() && normReValidate(reValidateModeSig.peek()) === "onChange") {
      runAfterEdit(path);
    } else {
      cancelRuns(path); // it is about the old value; leaving the field checks the new one
    }
  }

  const register = (path) => ({
    name: path,
    // A field with no initial value renders empty, not the text "undefined".
    value: readPath(valuesStore, path) ?? "",
    checked: readPath(valuesStore, path) ?? false,
    error: computed(() => readPath(errorsStore, path)),
    // A list or an object has a flag per part.
    isTouched: computed(() => hasTruthy(readPath(touchedStore, path))),
    oninput: (e) => {
      const t = e.target;
      updateValue(path, t.type === "checkbox" ? t.checked : t.value);
    },
    // For a component whose value is no text: a number, a list, a range, files.
    onValueChange: (value) => updateValue(path, value),
    onblur: () => {
      writePath(touchedStore, path, true);
      const mode = normMode(modeSig.peek());
      if (mode === "onBlur") runValidation(path);
      else if (
        hasErrors() &&
        normReValidate(reValidateModeSig.peek()) === "onBlur"
      ) {
        runValidation(path);
      }
    },
  });

  // --- lists: a row's errors and touched flags move with it
  // `edit(rows, isValues)` runs over the values, and over the flags of the same rows.
  function editList(path, edit) {
    // A check of a row still running would land on whichever row has its place now.
    cancelRuns(path);
    batch(() => {
      if (!Array.isArray(readRaw(toRawValue(valuesStore), path))) writePath(valuesStore, path, []);
      const values = readPath(valuesStore, path);
      const length = values.length;
      // Before the values change, so a row never shows its neighbour's error.
      for (const store of [errorsStore, touchedStore]) {
        const flags = readRaw(toRawValue(store), path);
        if (flags === null || typeof flags !== "object") continue; // none, or the list's own
        const rows = Array.from({ length }, (_, i) => flags[i]);
        edit(rows, false);
        if (store === touchedStore) writePath(store, path, rows.map((row) => row ?? false));
        else if (rows.some(hasTruthy)) writePath(store, path, Object.fromEntries(Object.entries(rows).filter(([, row]) => hasTruthy(row))));
        else deletePath(store, path);
      }
      edit(values, true);
    });
    // The list's own error ("Add at least one") and the form's may be answered now. The rows'
    // are not checked: a new one is empty, and nobody has been there yet.
    if (!hasErrors() || (check && normMode(modeSig.peek()) === "onChange")) return;
    if (check) runValidation(path, { own: true });
    else applyErrors(NO_ERRORS, path, true);
  }

  // An index outside the list changes nothing, so "move up" needs no check on the first row.
  const list = (path) => {
    const insertAt = (index, value) => {
      const row = snapshot(value); // the same blank row may be added many times
      editList(path, (rows, isValues) => rows.splice(Math.max(0, index), 0, isValues ? row : undefined));
    };
    const has = (index) => Number.isInteger(index) && index >= 0 && index < (readRaw(toRawValue(valuesStore), path)?.length ?? 0);
    return {
      append: (value) => insertAt(Infinity, value),
      insert: insertAt,
      remove: (index) => {
        if (has(index)) editList(path, (rows) => rows.splice(index, 1));
      },
      move: (from, to) => {
        if (has(from) && has(to) && from !== to) editList(path, (rows) => rows.splice(to, 0, rows.splice(from, 1)[0]));
      },
    };
  };

  // --- submit / reset
  const handleSubmit = (fn) => async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    // `currentTarget` is gone after the first await.
    const formEl = (e?.currentTarget ?? e?.target)?.closest?.("form");
    syncStore(touchedStore, mirrorLeaves(snapshot(valuesStore), true));
    isSubmittingSig.value = true;
    submitCountSig.value++;
    // `finally` covers a validator that throws or rejects as well as `fn`, so a
    // failed submit never leaves the form stuck in `isSubmitting`.
    try {
      // Without a validator, errors from the last try must not hold this one back.
      if (!check) applyErrors(NO_ERRORS);
      // The values as they are checked: an edit during an async check is not part of this submit.
      const values = snapshot(valuesStore);
      const found = await runValidation("", { always: true });
      if (!found.form && !hasTruthy(found.fields)) {
        await fn("values" in found ? found.values : values);
        if (!hasErrors()) isSubmittedSig.value = true;
      }
      touchErrors(toRawValue(errorsStore));
    } finally {
      isSubmittingSig.value = false;
    }
    // Refused, by the validator or by `fn` calling `setError` or `setErrors`.
    if (formEl && options.focusError !== false && hasTruthy(toRawValue(errorsStore))) {
      await null; // the page shows the errors first
      focusFirstError(formEl);
    }
  };

  // The first field with an error may be out of view, and a screen reader says nothing about it
  // until it has the focus. A control that cannot take the focus (hidden, disabled) is skipped.
  function focusFirstError(formEl) {
    for (const el of formEl.querySelectorAll('input, select, textarea, [aria-invalid="true"]')) {
      const wrong = el.getAttribute("aria-invalid") === "true" || (el.name && hasTruthy(readRaw(toRawValue(errorsStore), el.name)));
      if (!wrong || el.type === "hidden") continue;
      el.focus();
      if (el.ownerDocument.activeElement === el) return;
    }
  }

  // The values say which fields there are, so one that has no value yet, or an empty list, is
  // not touched with the rest. Its error shows that it was submitted.
  function touchErrors(errors, prefix = "") {
    for (const [key, error] of Object.entries(errors)) {
      const path = prefix + key;
      if (error && typeof error === "object") touchErrors(error, `${path}.`);
      else if (error && !hasTruthy(readRaw(toRawValue(touchedStore), path))) writePath(touchedStore, path, true);
    }
  }

  const reset = (newValues) => {
    batch(() => {
      if (newValues !== undefined) initialValues = clone(newValues);
      syncStore(valuesStore, clone(initialValues));
      cancelRuns(""); // a check still running is about the old values
      applyErrors(NO_ERRORS);
      syncStore(touchedStore, mirrorLeaves(initialValues, false));
      syncStore(changedStore, {});
      isSubmittedSig.value = false;
    });
  };

  // An error from outside the validator — typically the server refusing a submit.
  // An empty message clears it; the next validation of the field, or reset(),
  // replaces it like any other error. The path "" is the form as a whole.
  const setError = (path, message) => {
    if (!path) formErrorSig.value = message || undefined;
    else if (message) writePath(errorsStore, path, message);
    else deletePath(errorsStore, path);
  };

  // All errors at once: the `issues` a server function refuses its input with (or any Standard
  // Schema's), or an errors object as `validate` returns it.
  const setErrors = (errors) => {
    if (errors === null || typeof errors !== "object") {
      throw new TypeError("setErrors(): expected a list of issues or an errors object");
    }
    applyErrors(Array.isArray(errors) ? fromIssues(errors) : fromErrors(errors));
  };

  // --- derived flags
  const isValidSig = computed(() => !hasTruthy(errorsStore) && !formErrorSig.value);
  const isTouchedSig = computed(() => hasTruthy(touchedStore));
  const isChangedSig = computed(() => hasTruthy(changedStore));

  const form = {
    register,
    list,
    handleSubmit,
    reset,
    setError,
    setErrors,
    _updateConfig(newMode, newReValidateMode) {
      batch(() => {
        modeSig.value = newMode;
        reValidateModeSig.value = newReValidateMode;
      });
    },
    _notifySignals() {}, // legacy no-op: reactive stores notify on write
    get values() { return valuesStore; },
    get errors() { return errorsStore; },
    get touched() { return touchedStore; },
    get changed() { return changedStore; },
    _signals: {
      values: storeSignal(valuesStore),
      errors: storeSignal(errorsStore),
      touched: storeSignal(touchedStore),
      changed: storeSignal(changedStore),
    },
  };

  Object.defineProperties(form, {
    formError: { get: () => formErrorSig.value, enumerable: true },
    isValid: { get: () => isValidSig.value, enumerable: true },
    isChanged: { get: () => isChangedSig.value, enumerable: true },
    isTouched: { get: () => isTouchedSig.value, enumerable: true },
    isSubmitting: { get: () => isSubmittingSig.value, enumerable: true },
    isValidating: { get: () => isValidatingSig.value, enumerable: true },
    isSubmitted: { get: () => isSubmittedSig.value, enumerable: true },
    submitCount: { get: () => submitCountSig.value, enumerable: true },
  });

  return form;
}

// --- shared helpers (no per-form state)

/** What a check found: errors per field as a tree, and the error of the form as a whole. */
const NO_ERRORS = Object.freeze({ fields: Object.freeze({}), form: undefined });

const isSchema = (v) => typeof v?.["~standard"]?.validate === "function";

/** The form's validator as `(values) => found`, or a promise of it; null when it has none. */
function checkerOf({ schema, validator, validate }) {
  const fn = validator || validate;
  if (schema != null) {
    if (!isSchema(schema)) {
      throw new TypeError("createForm({ schema }): the schema must implement Standard Schema (zod, valibot, arktype…)");
    }
    if (fn) throw new TypeError("createForm(): give either `schema` or a validator function, not both");
    const found = (result) => {
      if (!result.issues) return { ...NO_ERRORS, values: result.value };
      return result.issues.length ? fromIssues(result.issues) : { fields: {}, form: INVALID };
    };
    // A schema takes no signal: the result of an outdated check is only ignored.
    return (values) => mapResult(schema["~standard"].validate(values), found);
  }
  if (!fn) return null;
  // Some schemas are functions too, so they would run and find nothing.
  if (isSchema(fn)) throw new TypeError("createForm(): pass a schema as `schema`, not as a validator function");
  return (values, context) => mapResult(fn(values, context), (r) => fromErrors((r && r.errors !== undefined ? r.errors : r) || {}));
}

const mapResult = (result, fn) => (typeof result?.then === "function" ? Promise.resolve(result).then(fn) : fn(result));

// An issue without a message must still count as an error.
const INVALID = "Invalid value";

/** Standard Schema issues as errors. The first issue of a path wins, as does a part's over its list's. */
function fromIssues(issues) {
  const fields = {};
  let form;
  for (const { path, message } of issues) {
    const keys = (path ?? []).map((p) => String(p !== null && typeof p === "object" ? p.key : p));
    if (!keys.length || keys.includes("__proto__")) form ??= message || INVALID;
    else putError(fields, keys, message || INVALID);
  }
  return { fields, form };
}

/** An errors object as errors: `""` is the form's own, and `"user.name"` may be a key. */
function fromErrors({ "": form, ...errors }) {
  const dotted = Object.keys(errors).filter((key) => key.includes("."));
  if (!dotted.length) return { fields: errors, form: form || undefined };
  const fields = clone(errors);
  for (const key of dotted) {
    delete fields[key];
    if (errors[key]) putError(fields, key.split("."), errors[key]);
  }
  return { fields, form: form || undefined };
}

function putError(fields, keys, error) {
  let node = fields;
  for (const key of keys.slice(0, -1)) {
    if (!Object.hasOwn(node, key) || !node[key] || typeof node[key] !== "object") node[key] = {};
    node = node[key];
  }
  const last = keys.at(-1);
  if (!Object.hasOwn(node, last) || !node[last]) node[last] = error;
}

/** Raw (non-reactive) deep read by dot-path. */
function readRaw(obj, path) {
  let node = obj;
  for (const p of path.split(".")) {
    if (node == null || typeof node !== "object") return undefined;
    node = node[p];
  }
  return node;
}

/** Whether any leaf is truthy — the basis of isValid/isTouched/isChanged. */
function hasTruthy(obj) {
  if (obj == null || typeof obj !== "object") return !!obj;
  return Object.values(obj).some(hasTruthy);
}

/** Mirror a tree's structure, replacing every leaf with `leaf`. */
function mirrorLeaves(obj, leaf) {
  if (obj == null || typeof obj !== "object") return leaf;
  const res = Array.isArray(obj) ? [] : {};
  for (const k of Object.keys(obj)) res[k] = mirrorLeaves(obj[k], leaf);
  return res;
}

/** Subscribe the active consumer to every path in a store (deep). */
function deepTrack(store) {
  const raw = toRawValue(store);
  if (raw == null || typeof raw !== "object") return;
  for (const k of Object.keys(store)) {
    const v = store[k];
    if (v && typeof v === "object") deepTrack(v);
  }
}

/**
 * A preact-style signal facade over a reactive store for the advanced `_signals`
 * API: `.value` snapshots/replaces the whole tree, `.subscribe(cb)` fires
 * immediately then once per change.
 */
function storeSignal(store) {
  return {
    get value() {
      return snapshot(store);
    },
    set value(v) {
      const next = v || {};
      const raw = toRawValue(store);
      for (const k of Object.keys(raw)) if (!(k in next)) delete store[k];
      for (const k of Object.keys(next)) store[k] = next[k];
    },
    peek() {
      return toRawValue(store);
    },
    subscribe(cb) {
      return effect(() => {
        deepTrack(store);
        cb(snapshot(store));
      });
    },
  };
}
