import { Meter } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <Meter label="الصور" value={30} low={60} high={85} optimum={0} />
      <Meter label="النسخ الاحتياطية" value={94} low={60} high={85} optimum={0} valueText="9.4 من 10 غيغابايت" />
    </>
  );
}
