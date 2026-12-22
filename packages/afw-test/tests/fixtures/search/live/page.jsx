import { router } from "@opentf/afw";
import { search } from "../search.js";
import Child from "../Child.jsx";
export function generateMetadata({ query }) { return { title: `Page ${query.page ?? 1}` }; }
export default function Live({ query }) {
  let typed = $state("");
  const doubled = $derived(search.value.page * 2);
  return <section>
    <h1>Live</h1>
    <input id="box" value={typed} oninput={(e) => typed = e.target.value} />
    <p id="out">{query.page ?? "-"}|{router.query.page ?? "-"}|{search.value.page}|{doubled}|{router.data?.rows?.join() ?? "-"}</p>
    {search.value.page > 1 && <b id="more">more</b>}
    <Child label={search.value.sort} />
  </section>;
}
