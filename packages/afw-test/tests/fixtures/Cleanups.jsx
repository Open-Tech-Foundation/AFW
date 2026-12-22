export default function Cleanups({ ran }) {
  let n = $state(0);
  onCleanup(() => ran.push("first"));
  onCleanup(() => { throw new Error("cleanup failed"); });
  onCleanup(() => ran.push("last"));
  return <button onclick={() => n++}>Count: {n}</button>;
}
