import { ContextProvider, Link, onMount } from "@opentf/afw";

import Card from "./Card.jsx";
import Row from "./Row.jsx";
import { Theme } from "./theme.js";

const badge = <em>new</em>;

export default function Board({ rows, theme, onPick }) {
  let picked = $state(null);
  let mounted = $state(false);
  let list = $state(rows);
  onMount(() => {
    mounted = true;
  });
  const pick = (row) => {
    picked = row.name;
    onPick?.(row);
  };
  return (
    <main>
      {badge}
      <Link href="/home">Home</Link>
      <p>{mounted ? "live" : "static"}</p>
      <Card title="Rows">
        <ContextProvider context={Theme} value={theme}>
          <ul>
            {list.map((row) => (
              <Row key={row.id} item={row} onPick={pick} format={(s) => s.toUpperCase()} />
            ))}
          </ul>
        </ContextProvider>
      </Card>
      {picked && <output>{picked}</output>}
      <button onclick={() => (list = [...list, { id: 9, name: "zed" }])}>add</button>
    </main>
  );
}
