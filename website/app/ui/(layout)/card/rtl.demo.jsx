import { Button, Card } from "@opentf/afw-ui";

export default function Rtl() {
  let open = $state(false);
  return (
    <Card>
      <h3>الاستخدام</h3>
      <p>4,210 طلبات اليوم، بزيادة 12% عن الأمس.</p>
      {open ? <p>أمس: 3,810 طلبات. وكان أكثر الأوقات ازدحامًا الساعة 9 صباحًا.</p> : null}
      <footer><Button size="sm" onclick={() => { open = !open; }}>{open ? "إخفاء التقرير" : "فتح التقرير"}</Button></footer>
    </Card>
  );
}
