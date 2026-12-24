// An app's own component on the kit: its words come from `t`, the kit's come by themselves.
import { t } from "@opentf/afw-i18n";
import { Dialog, DialogContent, DialogTitle, DialogTrigger, Field, TextField } from "@opentf/afw-ui";

export function InviteButton({ people, closeLabel }) {
  return (
    <Dialog>
      <DialogTrigger id="invite">{t("team.invite")}</DialogTrigger>
      <DialogContent closeLabel={closeLabel}>
        <DialogTitle>{t("team.invite")}</DialogTitle>
        <p id="people">{t("team.people", { count: people })}</p>
        <Field label={t("team.name")}><TextField /></Field>
      </DialogContent>
    </Dialog>
  );
}
