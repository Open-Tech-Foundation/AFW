// CommandPalette: every action of an app behind one search field, opened with Ctrl+K (⌘K).
//
//   <CommandPalette open={open} onOpenChange={(o) => (open = o)} options={[
//     { value: "new", label: "New file", group: "File", shortcut: "Ctrl+N", icon: () => <Plus />, onSelect: newFile },
//     { value: "docs", label: "Open the docs", href: "/docs" },
//   ]} />
//
// - Options are as in Combobox (Option.jsx), and can have a `shortcut`, which is only shown, an
//   `href` to go to, or their own `onSelect`. The palette's `onSelect(value, option)` hears all.
// - It closes first, which gives the focus back, and runs the choice then: that may open a dialog.
// - `hotkey` is the letter with Ctrl, or ⌘ on a Mac. `hotkey={false}` for none. It is best
//   opened by a button as well: nobody sees a shortcut, and a phone has none.
// - For results from a server: `filter={false}`, `onInputChange` and `loading`.
//
// A modal Dialog around the listbox pattern: the focus stays in the field and
// `aria-activedescendant` names the highlighted option, at first the first one.

import { untracked } from "@opentf/afw";
import { announce } from "../internal/announce.js";
import { visit } from "../internal/navigate.js";
import { uiText } from "../internal/texts.js";
import { Dialog, DialogContent, DialogTitle } from "./Dialog.jsx";
import { ariaKeys } from "./Menu.jsx";
import { arrange, OptionBody, search, sections } from "./Option.jsx";
import { Spinner } from "./Status.jsx";

const HIDDEN = "position:absolute;inline-size:1px;block-size:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
const isMac = () => /mac|iphone|ipad/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? "");

export function CommandPalette({ open, defaultOpen = false, onOpenChange, options, onSelect, hotkey = "k", label, placeholder, filter = true, loading = false, onInputChange, emptyText, resultsText, classes, ...rest }) {
  const listId = $id();
  const input = $ref();
  let internal = $state(defaultOpen);
  let query = $state("");
  let active = $state(-1); // -1: the first that can be chosen

  const isOpen = $derived(open === undefined || open === null ? internal : Boolean(open));
  const setOpen = (next) => {
    if (next === isOpen) return;
    internal = next;
    onOpenChange?.(next);
  };
  const all = $derived(arrange(options));
  const shown = $derived(filter ? search(all, query) : all);
  const groups = $derived(sections(shown));
  const activeOption = $derived(shown[active] ?? shown.find((o) => !o.disabled));
  const optionId = (o) => `${listId}-${o.index}`;

  // Each time from the start. On opening, not closing: the list would jump while it fades.
  $effect(() => {
    if (!isOpen) return;
    query = "";
    active = -1;
    untracked(() => onInputChange?.(""));
  });
  $effect(() => {
    const o = activeOption;
    if (isOpen && o) document.getElementById(optionId(o))?.scrollIntoView({ block: "nearest" });
  });

  let timer = 0;
  $effect(() => {
    const n = shown.length;
    clearTimeout(timer);
    if (!isOpen || !query || loading) return;
    timer = setTimeout(() => announce(n ? (resultsText?.(n) ?? uiText("results", { count: n })) : (emptyText ?? uiText("noResults"))), 500);
  });

  onMount(() => {
    const onKey = (e) => {
      if (!hotkey || e.defaultPrevented || e.repeat || e.altKey || e.shiftKey) return;
      if (isMac() ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey) return;
      // By its place too, for keyboards of other scripts.
      const letter = hotkey.toLowerCase();
      if (e.key.toLowerCase() !== letter && !(e.key > "\x7f" && e.code === `Key${letter.toUpperCase()}`)) return;
      if (!isOpen && document.querySelector("dialog:modal")) return; // a question comes first
      e.preventDefault();
      setOpen(!isOpen);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(timer);
    };
  });

  const choose = (o) => {
    if (!o || o.disabled) return;
    setOpen(false);
    const { index, ...option } = o;
    option.onSelect?.(option.value, option);
    onSelect?.(option.value, option);
    if (option.href) visit(option.href);
  };
  const move = (step) => {
    const n = shown.length;
    const from = shown.indexOf(activeOption);
    for (let i = 1; i <= n; i++) {
      const at = (from + step * i + n * 2) % n;
      if (!shown[at].disabled) return (active = at);
    }
  };
  const onKeyDown = (e) => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      move(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(activeOption);
    }
  };
  const onInput = (e) => {
    query = e.currentTarget.value;
    active = -1;
    onInputChange?.(query);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent {...rest} closedby="any" closeButton={false} class={["afw-ui-command", rest.class]}>
        <DialogTitle style={HIDDEN}>{label ?? uiText("commands")}</DialogTitle>
        <div class={["afw-ui-command-body", classes?.body]}>
          <div class={["afw-ui-command-field", classes?.field]}>
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M10.5 10.5L14 14M12 7A5 5 0 1 1 2 7a5 5 0 0 1 10 0z" /></svg>
            <input
              ref={input}
              type="text"
              class={["afw-ui-command-input", classes?.input]}
              role="combobox"
              aria-label={label ?? uiText("commands")}
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={isOpen && activeOption ? optionId(activeOption) : undefined}
              placeholder={placeholder ?? uiText("searchCommands")}
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              enterkeyhint="go"
              autofocus
              value={query}
              oninput={onInput}
              onkeydown={onKeyDown}
            />
            {loading ? <Spinner size="sm" label="" /> : null}
          </div>
          <div id={listId} role="listbox" class={["afw-ui-command-list", classes?.list]} aria-label={label ?? uiText("commands")} aria-busy={loading ? "true" : undefined}>
            {groups.map((g, n) => (
              <div key={g.name ?? ""} class={["afw-ui-option-group", classes?.group]} role={g.name ? "group" : "presentation"} aria-labelledby={g.name ? `${listId}-g${n}` : undefined}>
                {g.name ? <div id={`${listId}-g${n}`} role="presentation" class={["afw-ui-option-heading", classes?.heading]} onmousedown={(e) => e.preventDefault()}>{g.name}</div> : null}
                {g.rows.map((o) => (
                  <div
                    key={o.value}
                    id={optionId(o)}
                    role="option"
                    class={["afw-ui-command-option", classes?.option]}
                    aria-selected={activeOption === o ? "true" : "false"}
                    aria-disabled={o.disabled ? "true" : undefined}
                    aria-keyshortcuts={ariaKeys(o.shortcut)}
                    data-active={activeOption === o ? "" : undefined}
                    onmousedown={(e) => e.preventDefault()}
                    onpointermove={() => !o.disabled && activeOption !== o && (active = shown.indexOf(o))}
                    onclick={() => choose(o)}
                  >
                    <OptionBody option={o} icon={o.icon} classes={classes} />
                    {o.shortcut ? <span class={["afw-ui-item-keys", classes?.shortcut]} dir="ltr" aria-hidden="true">{o.shortcut}</span> : null}
                  </div>
                ))}
              </div>
            ))}
          </div>
          {shown.length === 0 ? <p class={["afw-ui-command-empty", classes?.empty]}>{loading ? uiText("loading") : (emptyText ?? uiText("noResults"))}</p> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
