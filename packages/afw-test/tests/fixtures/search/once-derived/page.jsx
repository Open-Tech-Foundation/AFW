import { search } from "../search.js";
export default function OnceDerived() { const page = $derived(search.value.page); const next = page + 1; return <p id="out">{next}</p>; }
