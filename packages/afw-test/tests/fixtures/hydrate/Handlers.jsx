function Box({ children, ...rest }) {
  return <div {...rest}>{children}</div>;
}
function Asks({ onclose }) {
  return <button onclick={() => (document.title = String(onclose()))}>ask</button>;
}

// Every way a handler reaches the page, each returning `false`.
export default function Handlers(props) {
  let open = $state(true);
  const no = () => { props.seen.push("ran"); return false; };
  const handlers = { onclick: no };
  return (
    <section>
      <a href="#a" onclick={() => (open = false)}>inline {String(open)}</a>
      <a href="#b" onclick={no}>named</a>
      <a href="#c" {...handlers}>spread</a>
      <Box onclick={no}><a href="#d">component</a></Box>
      <Box {...handlers}><a href="#e">component spread</a></Box>
      <a href="#f" onclick={(e) => { e.preventDefault(); return true; }}>cancelled</a>
      <Asks onclose={no} />
    </section>
  );
}
