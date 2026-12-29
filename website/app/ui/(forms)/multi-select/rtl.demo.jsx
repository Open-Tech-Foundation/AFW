import { Field, MultiSelect } from "@opentf/afw-ui";

const SKILLS = ["الاختبار", "البرمجة", "التحليل", "الترجمة", "التصميم", "الكتابة"];

export default function Rtl() {
  let skills = $state(["التصميم", "الكتابة"]);
  return (
    <Field label="المهارات">
      <MultiSelect
        options={SKILLS}
        value={skills}
        onValueChange={(v) => { skills = v; }}
        emptyText="لا توجد نتائج"
        resultsText={(count) => `النتائج: ${count}`}
        selectedText={(names) => `المحدد: ${names.join("، ")}`}
        addedText={(name) => `أُضيف ${name}`}
        removedText={(name) => `أُزيل ${name}`}
        removeLabel={(name) => `إزالة ${name}`}
      />
    </Field>
  );
}
