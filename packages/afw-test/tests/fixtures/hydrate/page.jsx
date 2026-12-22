import { ContextProvider, onCleanup, onMount } from "@opentf/afw";

import Card from "./Card.jsx";
import Row from "./Row.jsx";
import { Theme } from "./theme.js";

const TABS = [<Card title="one">first</Card>, "plain", <Card title="two">second</Card>];
const intro = <Card title="intro">hello</Card>;

export default function Page({ params, log }) {
  let n = $state(0);
  onMount(() => log("mount"));
  onCleanup(() => log("cleanup"));
  return (
    <article>
      <h1>{params.id}</h1>
      {intro}
      {TABS}
      <ContextProvider context={Theme} value="dark">
        <Row item={{ name: "ada" }} onPick={(row) => log(row.name)} format={(s) => s} />
      </ContextProvider>
      <button onclick={() => n++}>count {n}</button>
    </article>
  );
}
