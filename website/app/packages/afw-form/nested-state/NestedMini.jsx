import { createForm } from "@opentf/afw-form";
import { Button, Field, IconButton, TextField } from "@opentf/afw-ui";
import PackageDemo, { StatePanel } from "../../../components/PackageDemo.jsx";

// A nested `profile` object and a `tags` list, addressed by dotted paths, with the values beside them.
export default function NestedMini() {
  const form = createForm({
    initialValues: { profile: { firstName: "Ada", lastName: "Lovelace" }, tags: ["pilot"] },
  });

  return (
    <PackageDemo>
      <div class="pkg-split">
        <div class="pkg-form">
          <Field label="profile.firstName"><TextField {...form.register("profile.firstName")} /></Field>
          <Field label="profile.lastName"><TextField {...form.register("profile.lastName")} /></Field>
          {form.values.tags.map((_, i) => (
            <div class="pkg-tag">
              <TextField aria-label={`tags.${i}`} placeholder={`tags.${i}`} {...form.register(`tags.${i}`)} />
              <IconButton label={`Remove tags.${i}`} onclick={() => form.values.tags.splice(i, 1)}>
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
              </IconButton>
            </div>
          ))}
          <div class="pkg-actions">
            <Button onclick={() => form.values.tags.push("")}>Add a tag</Button>
            <Button variant="ghost" onclick={() => form.reset()}>Reset</Button>
          </div>
        </div>
        <StatePanel label="The form's values" value={form.values} />
      </div>
    </PackageDemo>
  );
}
