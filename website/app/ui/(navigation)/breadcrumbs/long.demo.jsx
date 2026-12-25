import { Breadcrumbs } from "@opentf/afw-ui";

export default function Long() {
  return (
    <Breadcrumbs
      items={[
        { label: "Home", href: "/" },
        { label: "Components", href: "/ui" },
        { label: "Navigation bar", href: "/ui/nav-bar" },
        { label: "Side navigation", href: "/ui/app-shell" },
        { label: "Navigation parts", href: "/ui/tabs" },
        { label: "Breadcrumbs", href: "/ui/breadcrumbs" },
      ]}
    />
  );
}
