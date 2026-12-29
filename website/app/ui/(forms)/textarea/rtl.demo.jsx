import { Field, Textarea } from "@opentf/afw-ui";

export default function Rtl() {
  let note = $state("اتركه عند مكتب الاستقبال.");
  return (
    <Field label="ملاحظة التوصيل" description={`${note.length} من 200 حرف`}>
      <Textarea rows="4" maxlength="200" value={note} onValueChange={(v) => { note = v; }} />
    </Field>
  );
}
