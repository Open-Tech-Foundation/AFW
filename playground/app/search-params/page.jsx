import { defineSearch, Link } from "@opentf/afw";
import { z } from "zod";

const search = defineSearch(z.object({
  q: z.string().default(""),
  sort: z.enum(["name", "price"]).default("name"),
  page: z.coerce.number().int().min(1).default(1),
}));

const SIZE = 5;
const items = Array.from({ length: 40 }, (_, i) => ({ id: i, name: `Item ${String(i + 1).padStart(2, "0")}`, price: (i * 37) % 100 }));

export default function SearchParamsDemo() {
  const found = $derived(items
    .filter((item) => item.name.toLowerCase().includes(search.value.q.toLowerCase()))
    .sort((a, b) => (search.value.sort === "price" ? a.price - b.price : a.name.localeCompare(b.name))));
  const pages = $derived(Math.max(1, Math.ceil(found.length / SIZE)));
  const rows = $derived(found.slice((search.value.page - 1) * SIZE, search.value.page * SIZE));

  return (
    <section className="mx-auto max-w-xl space-y-4 p-8">
      <h1 className="text-2xl font-bold">Search params</h1>
      <search className="flex gap-3">
        <label>
          Name{" "}
          <input type="search" value={search.value.q} oninput={(e) => search.set({ q: e.target.value, page: 1 }, { replace: true })} />
        </label>
        <label>
          Sort{" "}
          <select value={search.value.sort} onchange={(e) => search.set({ sort: e.target.value, page: 1 })}>
            <option value="name">Name</option>
            <option value="price">Price</option>
          </select>
        </label>
      </search>
      <p role="status">{found.length} found, page {search.value.page} of {pages}</p>
      <ul>
        {rows.map((item) => <li key={item.id}>{item.name}: ${item.price}</li>)}
      </ul>
      <div className="flex gap-3">
        <button disabled={search.value.page <= 1} onclick={() => search.set({ page: search.value.page - 1 })}>Previous</button>
        <button disabled={search.value.page >= pages} onclick={() => search.set({ page: search.value.page + 1 })}>Next</button>
        <Link href={search.href("/search-params", { sort: "price" })}>Cheapest first</Link>
      </div>
    </section>
  );
}
