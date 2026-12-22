export default function Guard({ log }) {
  let rows = $state(null);
  let n = $state(1);
  let user = $state({ name: "Ada" });
  let show = $state(true);
  let tick = $state(0);
  return (
    <div>
      <button onclick={() => (rows = ["x"])}>load</button>
      <button onclick={() => (rows = null)}>unload</button>
      <button onclick={() => n++}>n</button>
      <button onclick={() => (user = null)}>logout</button>
      <button onclick={() => (show = !show)}>show</button>
      <button onclick={() => tick++}>tick</button>
      <section>{!rows ? <i>loading</i> : rows.length === 0 ? <b>none</b> : <u>{rows.length}</u>}</section>
      <header>{n > 0 && user && <b>{user.name}</b>}</header>
      <footer>{show ? <div>{n > 0 ? <em>{log(tick)}</em> : null}</div> : null}</footer>
      <aside>{show ? <ol>{[1].map((x) => <li key={x}>{log("li" + tick)}</li>)}</ol> : null}</aside>
    </div>
  );
}
