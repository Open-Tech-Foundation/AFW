import { createForm } from "../index.js";

export default function RowsForm() {
  const form = createForm({
    initialValues: { rows: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }] },
    validate: ({ rows }) => ({ rows: Object.fromEntries(rows.map((row, i) => [i, row.name ? null : { name: `${row.id} needs a name` }])) }),
  });
  const rows = form.list("rows");
  const at = (row) => form.values.rows.indexOf(row);

  return (
    <ul>
      {form.values.rows.map((row) => (
        <li key={row.id}>
          <input {...form.register(`rows.${at(row)}.name`)} data-testid={row.id} />
          <em data-testid={`error-${row.id}`}>{form.errors.rows?.[at(row)]?.name}</em>
          <button onclick={() => rows.move(at(row), at(row) - 1)} data-testid={`up-${row.id}`}>Up</button>
          <button onclick={() => rows.remove(at(row))} data-testid={`remove-${row.id}`}>Remove</button>
        </li>
      ))}
      <output data-testid="values">{form.values.rows.map((row) => row.id + row.name).join()}</output>
    </ul>
  );
}
