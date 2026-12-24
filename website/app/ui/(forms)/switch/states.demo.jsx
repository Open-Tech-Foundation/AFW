import { Switch } from "@opentf/afw-ui";

export default function States() {
  return (
    <>
      <Switch checked onLabel="Ein" offLabel="Aus">WLAN</Switch>
      <Switch disabled>Disabled</Switch>
      <Switch disabled checked>Disabled, on</Switch>
    </>
  );
}
