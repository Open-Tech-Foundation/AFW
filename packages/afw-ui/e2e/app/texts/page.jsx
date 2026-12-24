import "./texts.js";
import { setLocale } from "@opentf/afw";
import { t } from "@opentf/afw-i18n";
import { Button, Calendar, Combobox, Confirmer, confirm, Container, DataTable, DatePicker, Field, FileUpload, Inline, Pagination, Stack, TextField } from "@opentf/afw-ui";
import { InviteButton } from "./InviteButton.jsx";

const ROWS = [{ id: 1, name: "Zoé", city: "Lyon" }, { id: 2, name: "Ada", city: "Tunis" }, { id: 3, name: "Bo", city: "Genève" }];

export default function TextsPage() {
  let selected = $state([1]);
  const go = (locale) => {
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    setLocale(locale);
  };
  onMount(() => (window.__afwReady = true));
  return (
    <main style="padding: 24px 0">
      <Container>
        <Stack>
          <h1>{t("team.title")}</h1>
          <Inline>
            <Button id="to-fr" onclick={() => go("fr")}>FR</Button>
            <Button id="to-ar" onclick={() => go("ar")}>AR</Button>
            <Button id="to-en" onclick={() => go("en")}>EN</Button>
            <InviteButton people={2} />
            <Button id="ask" onclick={() => confirm({ title: "?" })}>?</Button>
          </Inline>
          <DataTable caption={t("team.title")} rows={ROWS} rowKey="id" columns={[{ key: "name", label: t("team.name"), sortable: true }, { key: "city", label: "2" }]}
            selectable selected={selected} onSelectedChange={(ids) => (selected = ids)} actions={() => <Button size="sm">+</Button>} columnMenu />
          <Pagination page={2} pageCount={4} pageSize={10} />
          <div id="calendars"><Calendar months={1} /><div style="inline-size: 13.5rem"><Calendar /></div></div>
          <Field label="1"><Combobox options={["Lyon", "Tunis"]} /></Field>
          <Field label="4"><TextField id="search" name="q" value="Zo" placeholder={t("team.name")} title={t("team.title")} /></Field>
          <Button id="own-name" aria-label={t("team.invite")} class={t("team.title") === "Team" ? "is-en" : "is-other"}>+</Button>
          <Field label="2"><DatePicker defaultValue="2026-12-24" /></Field>
          <Field label="3"><FileUpload multiple maxFiles={3} maxSize={2000000} /></Field>
        </Stack>
        <Confirmer />
      </Container>
    </main>
  );
}
