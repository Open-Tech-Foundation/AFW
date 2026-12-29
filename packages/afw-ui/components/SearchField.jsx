// SearchField — a text field to search with: an icon, a clear button, and one call when the
// person stops typing.
//
//   <SearchField aria-label="Search boats" onSearch={(text) => load(text)} loading={busy} />
//   <Field label="Boat"><SearchField value={q} onValueChange={(v) => (q = v)} /></Field>
//
// - `onValueChange` runs on every key press, for a list that is already here. `onSearch` waits
//   `delay` ms (300) after the last one, for a request. Enter and clearing call it at once.
// - Text still being composed (Japanese, Chinese) is not searched for until it is chosen.
// - Esc clears the field; when it is empty, Esc is for the dialog around it.
// - `loading` turns the icon into a spinner. Say how many results there are on the page.
// Put it in a <search> element where it searches the whole site.

import { ClearButton } from "./Combobox.jsx";
import { InputGroup, TextField } from "./Field.jsx";

export function SearchField({ value, onValueChange, onSearch, delay = 300, loading = false, oninput, onblur, error, isTouched, checked, classes, ...rest }) {
  const frame = $id();
  let typed = $state(null); // newer than `value`, until the app passes it back
  const text = $derived(String(typed ?? value ?? ""));
  const fixed = "disabled" in rest || "readonly" in rest;
  let timer = 0;
  // By its frame: a ref on the icon is not set yet when a server page starts up.
  const input = () => document.querySelector(`[data-search="${frame}"] input`);

  const search = (wait) => {
    clearTimeout(timer);
    if (!onSearch) return;
    if (wait) timer = setTimeout(() => onSearch?.(input().value), delay);
    else onSearch(input().value);
  };
  const onInput = (e) => {
    typed = e.target.value;
    if (!e.isComposing) search(typed !== "");
  };
  const clear = () => {
    const el = input();
    el.value = "";
    el.dispatchEvent(new Event("input", { bubbles: true })); // as if typed: for the app and its form
    el.focus();
  };
  const onKeyDown = (e) => {
    if (e.target !== input() || e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") search(false);
    else if (e.key === "Escape" && text && !fixed) {
      e.preventDefault();
      clear();
    }
  };

  $effect(() => {
    void value;
    typed = null;
  });
  onMount(() => {
    const el = input();
    if (!el) return;
    if (el.value !== text) typed = el.value; // typed before the page was ready
    const form = el.form;
    const onReset = () => setTimeout(() => (typed = el.value));
    form?.addEventListener("reset", onReset);
    return () => {
      clearTimeout(timer);
      form?.removeEventListener("reset", onReset);
    };
  });

  return (
    <InputGroup
      data-search={frame}
      class={["afw-ui-search", classes?.root]}
      classes={classes}
      oninput={onInput}
      onkeydown={onKeyDown}
      oncompositionend={() => search(true)}
      start={
        <span class={["afw-ui-search-mark", classes?.mark]} aria-hidden="true">
          {loading ? (
            <span class={["afw-ui-spinner", classes?.spinner]}></span>
          ) : (
            <svg class={["afw-ui-search-icon", classes?.icon]} viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
              <circle cx="7" cy="7" r="4.5" />
              <path d="M10.5 10.5l3.5 3.5" />
            </svg>
          )}
        </span>
      }
      end={<ClearButton classes={classes} hidden={!text || fixed} onClear={clear} />}
    >
      <TextField
        enterkeyhint="search"
        autocomplete="off"
        {...rest}
        type="search"
        classes={classes}
        value={value}
        onValueChange={onValueChange}
        oninput={oninput}
        onblur={onblur}
        error={error}
        isTouched={isTouched}
      />
    </InputGroup>
  );
}
