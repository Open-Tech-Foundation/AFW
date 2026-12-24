import { router } from "@opentf/afw";
import { createI18n, t } from "@opentf/afw-i18n";
import { connectTexts } from "@opentf/afw-ui";

createI18n({
  locales: ["fr", "ar", "en"],
  defaultLocale: "fr",
  messages: {
    fr: {
      team: { title: "Équipe", people: "{count, plural, one {# personne} other {# personnes}}", invite: "Inviter une personne", name: "Nom" },
      ui: {
        close: "Fermer", clear: "Effacer", remove: "Retirer", removeItem: "Retirer {name}", previous: "Précédent", next: "Suivant",
        pagination: "Pagination des résultats", page: "Page numéro {page}", rowsPerPage: "Lignes par page", noResults: "Aucun résultat",
        results: "{count, plural, one {# résultat} other {# résultats}}", confirm: "Confirmer", cancel: "Annuler",
        chooseDate: "Choisir une date", previousMonth: "Mois précédent", nextMonth: "Mois suivant", month: "Mois", year: "Année",
        selectAllRows: "Sélectionner toutes les lignes", selectRow: "Sélectionner {name}", columns: "Colonnes",
        rowsSelected: "{count, plural, =0 {Aucune ligne sélectionnée} one {# ligne sélectionnée} other {# lignes sélectionnées}}",
        sortedAscending: "Trié par {column}, ordre croissant", sortedDescending: "Trié par {column}, ordre décroissant", resizeColumn: "Redimensionner {column}",
        dropFiles: "Déposez des fichiers ici ou choisissez-les sur votre appareil", filesAndSizeLimit: "{count, plural, one {Jusqu’à # fichier} other {Jusqu’à # fichiers}}, {size} chacun",
      },
    },
    ar: {
      team: { title: "الفريق", people: "{count, plural, two {شخصان} few {# أشخاص} other {# شخص}}", invite: "دعوة شخص", name: "الاسم" },
      ui: {
        close: "إغلاق", clear: "مسح", previous: "السابق", next: "التالي", rowsPerPage: "عدد الصفوف في الصفحة", columns: "الأعمدة",
        rowsSelected: "{count, plural, =0 {لا شيء محدد} one {صف واحد محدد} two {صفان محددان} few {# صفوف محددة} other {# صف محدد}}",
        dropFiles: "أفلت الملفات هنا أو اخترها", filesAndSizeLimit: "حتى {count} ملفات، {size} لكل ملف",
      },
    },
    en: { team: { title: "Team", people: "{count, plural, one {# person} other {# people}}", invite: "Invite a person", name: "Name" } },
  },
});

// This page only: the suite's other pages, rendered by the same server module, stay English.
connectTexts((key, values) => (router.pathname?.startsWith("/texts") ? t(key, values) : key));
