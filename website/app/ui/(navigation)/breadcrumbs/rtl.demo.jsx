import { Breadcrumbs } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Breadcrumbs
      label="مسار التنقل"
      items={[
        { label: "الرئيسية", href: "/" },
        { label: "المكونات", href: "/ui" },
        { label: "مسار التنقل", href: "/ui/breadcrumbs" },
      ]}
    />
  );
}
