import { invalidate, router } from "@opentf/afw";
import { Button, Card, Field, Inline, PageHeader, Stack, TextField } from "@opentf/afw-ui";
import { addTodo } from "./todos.server.ts";

export const metadata = { title: "Todos" };

export default function Todos() {
  let title = $state("");
  let saving = $state(false);
  const todos = $derived((router.data as { todos?: string[] } | undefined)?.todos ?? []);

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    saving = true;
    try {
      await addTodo({ title });
      title = "";
      await invalidate(); // reload this page's loader data
    } finally {
      saving = false;
    }
  }

  return (
    <Stack gap="lg">
      <PageHeader title="Todos" />
      <Card>
        <ul>
          {todos.map((todo: string) => <li>{todo}</li>)}
        </ul>
      </Card>
      <form onsubmit={add}>
        <Inline gap="sm" align="end">
          <Field label="New todo">
            <TextField value={title} onValueChange={(value: string) => (title = value)} />
          </Field>
          <Button type="submit" variant="filled" loading={saving}>Add</Button>
        </Inline>
      </form>
    </Stack>
  );
}
