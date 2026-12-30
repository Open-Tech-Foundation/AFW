// Your own Button: the kit's behavior, your looks.
import { Button } from "@opentf/afw-ui";
import { button } from "./look.js";

export function AppButton({ look = "main", children, ...rest }) {
  return <Button class={button[look]} {...rest}>{children}</Button>;
}
