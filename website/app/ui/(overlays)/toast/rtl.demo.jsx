import { Button, Switch, toast } from "@opentf/afw-ui";

export default function Rtl() {
  let turned = $state(false);
  const turn = (on) => {
    turned = on;
    document.documentElement.dir = on ? "rtl" : "ltr";
  };
  onMount(() => () => turn(false));
  return (
    <>
      <Switch checked={turned} onLabel="نعم" offLabel="لا" onCheckedChange={turn}>الصفحة من اليمين إلى اليسار</Switch>
      <Button onclick={() => { toast("حُفظ المشروع", { tone: "success", duration: 4000 }); }}>حفظ المشروع</Button>
    </>
  );
}
