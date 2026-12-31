import { createForm } from "@opentf/afw-form";
import { Field, TextField } from "@opentf/afw-ui";
import PackageDemo from "../../components/PackageDemo.jsx";

// Typing updates the one text that reads `form.values.name`.
export default function ReactiveMini() {
  const form = createForm({ initialValues: { name: "" } });

  return (
    <PackageDemo>
      <div class="pkg-form">
        <Field label="Your name"><TextField placeholder="Start typing…" {...form.register("name")} /></Field>
        <p class="pkg-hello">Hello, {form.values.name || "stranger"}</p>
      </div>
    </PackageDemo>
  );
}
