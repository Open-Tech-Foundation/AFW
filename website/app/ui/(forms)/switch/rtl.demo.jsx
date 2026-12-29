import { Switch } from "@opentf/afw-ui";

export default function Rtl() {
  let on = $state(true);
  return (
    <>
      <Switch checked={on} onLabel="نعم" offLabel="لا" onCheckedChange={(v) => { on = v; }}>تنبيهات البريد</Switch>
      <Switch onLabel="نعم" offLabel="لا">إظهار الأرشيف</Switch>
    </>
  );
}
