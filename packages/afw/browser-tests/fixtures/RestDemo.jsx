// `...rest` after the component is on the page: what the parent changes has to arrive.
export function Btn({ tone, label = "none", children, ...rest }) {
  return (
    <button type="button" data-tone={tone} data-label={`l-${label}`} {...rest} class={["btn", rest.class]} data-last={`last-${tone}`}>
      {children}
      <i>{rest.title}</i>
      {rest.title ? <b>titled</b> : <u>untitled</u>}
    </button>
  );
}

export function Wrap({ ...rest }) {
  return <Btn {...rest} tone="wrapped" />;
}

export function Entry({ ...rest }) {
  const role = $derived(rest.role ?? "textbox");
  return <input {...rest} data-role={role} />;
}

export function Pick({ children, ...rest }) {
  return <select {...rest}>{children}</select>;
}

// The caller's object, not a rest: attributes written after it still win when it changes.
export function Plain({ attrs, extra }) {
  return <p title="base" {...attrs} class="field" {...extra}>plain</p>;
}

export function Mounted({ log, ...rest }) {
  $effect(() => { log.push(rest.role); });
  onMount(() => { log.push("mount"); });
  return <s {...rest}>m</s>;
}

export default function RestDemo({ log }) {
  let n = $state(1);
  let show = $state(true);
  let here = $state(true);
  let attrs = $state({ title: "a1", class: "from-attrs", lang: "ta" });
  return (
    <main>
      <button id="next" onclick={() => n++}>next</button>
      <button id="toggle" onclick={() => (show = !show)}>toggle</button>
      <button id="here" onclick={() => (here = !here)}>here</button>
      <button id="attrs" onclick={() => (attrs = { title: "a2", class: "again" })}>attrs</button>
      <button id="bare" onclick={() => (attrs = {})}>bare</button>
      <Btn
        id="one" tone={`t${n}`} label={`x${n}`} title={show ? `title ${n}` : undefined} aria-label={`aria ${n}`}
        class={`c${n}`} style={{ color: n > 1 ? "red" : "blue" }} data-k={n} disabled={n > 1} aria-pressed={n > 1}
        type={show ? "submit" : undefined} data-tone={show ? "mine" : undefined} data-last="ignored"
      >one</Btn>
      <Wrap id="two" title={`deep ${n}`} data-k={n} />
      <Entry id="entry" name="q" value="start" placeholder={`hint ${n}`} role={n > 1 ? "searchbox" : undefined} required={n > 1} />
      <Pick id="pick" value={n > 1 ? "b" : "a"}><option value="a">A</option><option value="b">B</option></Pick>
      <Plain attrs={attrs} extra={{ "data-x": n }} />
      {here ? <Mounted log={log} id="mounted" role="note" data-k={n} /> : null}
    </main>
  );
}
