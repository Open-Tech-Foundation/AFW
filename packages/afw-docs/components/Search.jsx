// AFW Search-backed modal. The navbar's `SearchTrigger` and the global
// ⌘K / Ctrl+K shortcut open it via `window.__afwOpenSearch`, which this component
// installs on mount. The static index is generated after a release build (the `siteOutputPlugin`
// output hook, with `docs.search.provider === "afw"`) lives at `/_search/`; the reader is lazy so
// pages without a search never fetch its index.
//
// Note: results only exist against a built site (`dist/`). In dev there is no index,
// so the modal opens but reports no results — expected.
//
// The modal is `@opentf/afw-ui`'s Dialog: the page behind is inert, and Escape, a press
// outside and the × close it. Focus stays in the field while the arrow keys move through the
// results (a combobox and its listbox), so a screen reader reads each one as it is reached.
import { onCleanup, onMount, router } from "@opentf/afw";
import { Dialog, DialogContent } from "@opentf/afw-ui";
import { createSearch, excerptParts } from "../search.js";

const search = createSearch({ base: "/_search/" });

export default function Search() {
  let open = $state(false);
  let query = $state("");
  let results = $state([]);
  let active = $state(0);
  let loading = $state(false);
  let error = $state("");
  let controller;
  const listId = $id();
  const optionId = (i) => `${listId}-${i}`;

  let timer;
  let token = 0;

  async function runSearch(q) {
    const mine = ++token;
    controller?.abort();
    controller = new AbortController();
    error = "";
    if (!q.trim()) {
      results = [];
      loading = false;
      return;
    }
    loading = true;
    try {
      const found = await search.query(q, { limit: 10, signal: controller.signal });
      if (mine !== token) return; // a newer query superseded this one
      results = found.results;
      active = 0;
    } catch (e) {
      if (mine === token && e?.name !== "AbortError") {
        results = [];
        error = "Search is unavailable. Please try again.";
      }
    } finally {
      if (mine === token) loading = false;
    }
  }

  $effect(() => {
    const q = query;
    clearTimeout(timer);
    timer = setTimeout(() => runSearch(q), 150);
  });

  // Every way the dialog closes (Escape, a result, a press outside, the ×) ends here.
  const reset = () => {
    ++token;
    controller?.abort();
    clearTimeout(timer);
    loading = false;
    error = "";
    query = "";
    results = [];
    active = 0;
  };
  const onOpenChange = (next) => {
    open = next;
    if (!next) reset();
  };
  const go = (url) => {
    open = false;
    router.push(url);
  };

  const move = (by) => {
    if (!results.length) return;
    active = (active + by + results.length) % results.length;
    document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (e) => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown") move(1);
    else if (e.key === "ArrowUp") move(-1);
    else if (e.key === "Enter" && results[active]) go(results[active].url);
    else return;
    e.preventDefault();
  };

  onMount(() => {
    if (typeof window === "undefined") return;
    const openModal = () => (open = true);
    window.__afwOpenSearch = openModal;
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openModal();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (window.__afwOpenSearch === openModal) delete window.__afwOpenSearch;
    };
  });

  onCleanup(() => {
    ++token;
    clearTimeout(timer);
    controller?.abort();
  });

  const status = $derived(
    error || (!query.trim() || loading ? "" : results.length ? `${results.length} result${results.length === 1 ? "" : "s"}` : `No results for “${query}”.`),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent class="afwd-search-modal" aria-label="Search docs" closedby="any" closeLabel="Close search">
        <div class="afwd-search-field">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" stroke-linecap="round" />
          </svg>
          <input
            class="afwd-search-input-field"
            type="search"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={results.length ? "true" : "false"}
            aria-controls={listId}
            aria-activedescendant={results.length ? optionId(active) : undefined}
            placeholder="Search docs…"
            aria-label="Search docs"
            autocomplete="off"
            autofocus
            value={query}
            oninput={(e) => (query = e.target.value)}
            onkeydown={onKeyDown}
          />
        </div>
        {/* A result is a real link (it opens in a new tab as usual), out of the Tab order: the
            arrow keys reach it from the field. */}
        <div id={listId} class="afwd-search-results" role="listbox" aria-label="Results" hidden={results.length ? undefined : true}>
          {results.map((r, i) => (
            <a
              id={optionId(i)}
              href={r.url}
              role="option"
              tabindex="-1"
              aria-selected={i === active ? "true" : "false"}
              class="afwd-search-result"
              onclick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                go(r.url);
              }}
              onpointermove={() => (active = i)}
            >
              {r.meta?.breadcrumb ? <span class="afwd-search-result-crumb">{r.meta.breadcrumb}</span> : null}
              <span class="afwd-search-result-title">{r.title}</span>
              {r.section ? <span class="afwd-search-result-section">{r.section}</span> : null}
              <span class="afwd-search-result-excerpt">
                {excerptParts(r.excerpt, r.highlights).map((part) => <span>{part.match ? <mark>{part.text}</mark> : part.text}</span>)}
              </span>
            </a>
          ))}
        </div>
        <div class="afwd-search-status" role="status" data-found={results.length ? "" : undefined}>{status}</div>
        <div class="afwd-search-hint">
          <span class="afwd-search-hint-item">
            <kbd>↑</kbd>
            <kbd>↓</kbd>
            navigate
          </span>
          <span class="afwd-search-hint-item">
            <kbd>↵</kbd>
            select
          </span>
          <span class="afwd-search-hint-item">
            <kbd>esc</kbd>
            close
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
