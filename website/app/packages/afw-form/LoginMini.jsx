import { createForm } from "@opentf/afw-form";
import { Alert, Button, Field, PasswordField, TextField } from "@opentf/afw-ui";
import PackageDemo from "../../components/PackageDemo.jsx";

// The login form from the code sample above, running live.
export default function LoginMini() {
  let result = $state("");
  const form = createForm({ initialValues: { email: "", password: "" } });

  const onSubmit = async (values) => {
    result = "";
    await new Promise((r) => setTimeout(r, 600));
    result = values.email ? `Signed in as ${values.email}` : "Signed in";
  };

  return (
    <PackageDemo>
      <form onsubmit={form.handleSubmit(onSubmit)} class="pkg-form">
        <Field label="Email"><TextField type="email" placeholder="you@example.com" {...form.register("email")} /></Field>
        <Field label="Password"><PasswordField {...form.register("password")} /></Field>
        <div><Button type="submit" variant="filled" loading={form.isSubmitting}>Sign in</Button></div>
        {result ? <Alert tone="success">{result}</Alert> : null}
      </form>
    </PackageDemo>
  );
}
