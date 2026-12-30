import { CircularProgress } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <>
      <CircularProgress label="الرفع" value={40} showValue />
      <CircularProgress label="الاتصال" />
    </>
  );
}
