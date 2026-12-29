import { Checkbox } from "@opentf/afw-ui";

export default function Rtl() {
  let agreed = $state(true);
  return (
    <>
      <Checkbox checked={agreed} onCheckedChange={(on) => { agreed = on; }}>أوافق على الشروط</Checkbox>
      <Checkbox disabled>أرسل لي الأخبار</Checkbox>
    </>
  );
}
