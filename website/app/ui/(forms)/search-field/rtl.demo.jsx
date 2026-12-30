import { Field, SearchField } from "@opentf/afw-ui";

export default function Rtl() {
  return <Field label="ابحث عن قارب" description="بالاسم أو الرصيف."><SearchField value="مارلين" /></Field>;
}
