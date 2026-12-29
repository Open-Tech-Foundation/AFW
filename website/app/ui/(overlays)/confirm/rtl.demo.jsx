import { Button, confirm, Switch } from "@opentf/afw-ui";

export default function Rtl() {
  let turned = $state(false);
  const turn = (on) => {
    turned = on;
    document.documentElement.dir = on ? "rtl" : "ltr";
  };
  onMount(() => () => turn(false));
  const ask = () => confirm({
    title: "هل تريد حذف هذا المشروع؟",
    description: "ستُحذف صفحاته وسجله.",
    confirmLabel: "حذف",
    cancelLabel: "إلغاء",
    tone: "danger",
  });
  return (
    <>
      <Switch checked={turned} onLabel="نعم" offLabel="لا" onCheckedChange={turn}>الصفحة من اليمين إلى اليسار</Switch>
      <Button tone="danger" onclick={ask}>حذف المشروع</Button>
    </>
  );
}
