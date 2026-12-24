import { Switch } from "@opentf/afw-ui";

export default function Basic() {
  let on = $state(true);
  return (
    <Switch checked={on} onCheckedChange={(v) => { on = v; }}>Email alerts</Switch>
  );
}
