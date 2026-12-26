import { createForm } from "../index.js";

export default function RowsForm() {
  const form = createForm({
    initialValues: { rows: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }] },
    validate: ({ rows }) => ({ rows: Object.fromEntries(rows.map((row, i) => [i, row.name ? null : { name: `${row.id} needs a name` }])) }),
  });
  const rows = form.list("rows");

  return (
    <ul>
      {form.values.rows.map((row, i) => (
        <li key={row.id}>
          <input {...form.register(`rows.${i}.name`)} data-testid={row.id} />
          <em data-testid={`error-${row.id}`}>{form.errors.rows?.[i]?.name}</em>
          <button onclick={() => rows.move(i, i - 1)} data-testid={`up-${row.id}`}>Up</button>
          <button onclick={() => rows.remove(i)} data-testid={`remove-${row.id}`}>Remove</button>
        </li>
      ))}
      <output data-testid="values">{form.values.rows.map((row) => row.id + row.name).join()}</output>
    </ul>
  );
}
