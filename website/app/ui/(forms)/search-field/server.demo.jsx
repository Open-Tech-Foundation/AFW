import { Field, SearchField, Text } from "@opentf/afw-ui";

export default function Server() {
  let loading = $state(false);
  let asked = $state("");
  const search = async (text) => {
    asked = "";
    if (!text) return;
    loading = true;
    await new Promise((done) => setTimeout(done, 900)); // your request
    loading = false;
    asked = text;
  };
  return (
    <>
      <Field label="Customers"><SearchField onSearch={search} loading={loading} /></Field>
      <Text tone="muted">{asked ? `Asked the server for "${asked}".` : "Type a name."}</Text>
    </>
  );
}
