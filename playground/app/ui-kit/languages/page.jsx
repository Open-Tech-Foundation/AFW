import "./i18n.js";
import { router, setLocale } from "@opentf/afw";
import { t } from "@opentf/afw-i18n";
import { Button, Calendar, confirm, Confirmer, DataTable, FileUpload, Heading, Inline, Pagination, Stack, Text, ToggleGroup, ToggleItem } from "@opentf/afw-ui";
import { InviteButton } from "./InviteButton.jsx";

const PEOPLE = [{ id: 1, name: "Zoé", city: "Lyon" }, { id: 2, name: "Ada", city: "Tunis" }, { id: 3, name: "Bo", city: "Genève" }];

// The kit's own texts follow the language. What Arabic lacks here shows in English.
export default function Languages() {
  let selected = $state([1]);
  onMount(() => {
    setLocale("en");
    return () => setLocale("en");
  });
  return (
    <main lang={router.locale} dir={router.locale === "ar" ? "rtl" : "ltr"} data-theme="light" style="background: var(--afw-ui-canvas); color: var(--afw-ui-ink); font-family: var(--afw-ui-font); padding: 16px; border-radius: 12px; max-width: 720px">
      <Stack gap={6}>
        <Heading level={1}>{t("team.title")}</Heading>
        <Text tone="muted">Only <code>connectTexts(t)</code> connects the kit to these languages.</Text>
        <ToggleGroup label="Language" value={router.locale ?? "en"} onValueChange={(locale) => setLocale(locale)}>
          <ToggleItem value="en">English</ToggleItem>
          <ToggleItem value="fr">Français</ToggleItem>
          <ToggleItem value="ar">العربية</ToggleItem>
        </ToggleGroup>
        <Inline>
          <InviteButton people={2} />
          <Button onclick={() => confirm({ title: t("team.invite") })}>confirm()</Button>
        </Inline>
        <DataTable caption={t("team.title")} rows={PEOPLE} rowKey="id" columns={[{ key: "name", label: t("team.name"), sortable: true }, { key: "city", label: "City" }]}
          selectable selected={selected} onSelectedChange={(ids) => (selected = ids)} actions={() => <Button size="sm">OK</Button>} columnMenu />
        <Pagination page={2} pageCount={4} pageSize={10} />
        <Calendar />
        <FileUpload aria-label="Files" multiple maxFiles={3} maxSize={2000000} />
      </Stack>
      <Confirmer />
    </main>
  );
}
