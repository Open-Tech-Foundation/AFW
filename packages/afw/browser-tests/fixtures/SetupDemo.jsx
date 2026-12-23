// A component whose setup reads its own state, in a condition and in a list.
export function Counter(props) {
  let a = $state(1);
  let b = $state(a * 10);
  onMount(() => {
    props.born?.();
  });
  return <button type="button" class={props.kind} onclick={() => (a = a + 1)}>{a}/{b}</button>;
}

export function SetupDemo(props) {
  let show = $state(false);
  let items = $state([]);
  return (
    <div>
      <button type="button" data-testid="show" onclick={() => { show = true; items = [1]; }}>show</button>
      {show ? <Counter kind="cond" born={props.born} /> : null}
      <ul>{items.map((k) => <Counter key={k} kind="item" born={props.born} />)}</ul>
    </div>
  );
}
