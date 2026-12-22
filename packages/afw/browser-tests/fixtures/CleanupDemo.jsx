import { onCleanup, onMount } from "@opentf/afw";

function Timer({ name }) {
  $effect(() => {
    window.__live.add(`effect ${name}`);
    return () => window.__live.delete(`effect ${name}`);
  });
  onMount(() => {
    window.__live.add(`mount ${name}`);
    return () => window.__live.delete(`mount ${name}`);
  });
  onCleanup(() => window.__cleaned.push(name));
  return <i class="timer">{name}</i>;
}

export default function CleanupDemo() {
  let show = $state(true);
  let names = $state(["a", "b", "c"]);
  return (
    <div>
      {show && <section><Timer name="nested" /></section>}
      {names.map((name) => <Timer key={name} name={name} />)}
      <button data-testid="toggle" onclick={() => (show = !show)}>toggle</button>
      <button data-testid="drop" onclick={() => (names = ["c", "a"])}>drop b, move c</button>
    </div>
  );
}
