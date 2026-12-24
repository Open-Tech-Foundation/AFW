import { Breadcrumbs } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Breadcrumbs
      items={[
        { label: "Home", href: "/" },
        { label: "Components", href: "/ui" },
        { label: "Breadcrumbs", href: "/ui/breadcrumbs" },
      ]}
    />
  );
}
