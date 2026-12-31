import { fmt, t, createI18n } from "@opentf/afw-i18n";
import { router, setLocale } from "@opentf/afw";
import { IconButton, ToggleGroup, ToggleItem } from "@opentf/afw-ui";
import PackageDemo from "../../components/PackageDemo.jsx";

// Hero demo for @opentf/afw-i18n: a localized order receipt. Tap a language and the
// whole card re-renders fine-grained — ICU plurals, currency, dates, relative time,
// and list formatting all follow the active locale (Arabic flips the card to RTL).
//
// In a real app the locale comes from the URL (`/fr/…`) and switching is a
// navigation; here we drive it with `setLocale` so the demo lives on one page.

createI18n({
  locales: ["en", "fr", "ja", "ar"],
  defaultLocale: "en",
  messages: {
    en: {
      greeting: "Welcome back, {name}",
      "cart.items": "{count, plural, =0 {Your cart is empty} one {# item} other {# items}}",
      total: "Order total",
      placed: "Ordered {when}",
      ships: "Ships in {days, plural, one {# day} other {# days}}",
      "item.coffee": "Coffee beans",
      "item.mug": "Ceramic mug",
      "item.book": "Brewing guide",
    },
    fr: {
      greeting: "Bon retour, {name}",
      "cart.items": "{count, plural, =0 {Votre panier est vide} one {# article} other {# articles}}",
      total: "Total de la commande",
      placed: "Commandé {when}",
      ships: "Expédié dans {days, plural, one {# jour} other {# jours}}",
      "item.coffee": "Grains de café",
      "item.mug": "Tasse en céramique",
      "item.book": "Guide de préparation",
    },
    ja: {
      greeting: "おかえりなさい、{name}さん",
      "cart.items": "{count, plural, =0 {カートは空です} other {商品#点}}",
      total: "ご注文合計",
      placed: "注文日: {when}",
      ships: "{days}日で発送",
      "item.coffee": "コーヒー豆",
      "item.mug": "陶器のマグカップ",
      "item.book": "淹れ方ガイド",
    },
    ar: {
      greeting: "مرحبًا بعودتك، {name}",
      "cart.items":
        "{count, plural, zero {سلتك فارغة} one {عنصر واحد} two {عنصران} few {# عناصر} many {# عنصرًا} other {# عنصر}}",
      total: "إجمالي الطلب",
      placed: "تم الطلب {when}",
      ships: "يُشحن خلال {days} يوم",
      "item.coffee": "حبوب البن",
      "item.mug": "كوب سيراميك",
      "item.book": "دليل التحضير",
    },
  },
});

// Currency + amount per locale (shows real currency formatting differences).
const MONEY = { en: ["USD", 42], fr: ["EUR", 39], ja: ["JPY", 6200], ar: ["SAR", 158] };
const ORDER_DATE = new Date(Date.UTC(2026, 5, 28));

export default function LocaleDemo() {
  // This demo owns the (global) locale; start it in English. In a real app the
  // locale comes from the URL, so you wouldn't set it imperatively.
  setLocale("en");
  let count = $state(2);

  // Active-locale reads (each re-runs when router.locale changes).
  const money = () => {
    const [cur, amt] = MONEY[router.locale] ?? MONEY.en;
    return fmt.currency(amt, cur);
  };
  const items = () => fmt.list([t("item.coffee"), t("item.mug"), t("item.book")]);
  const placedWhen = () => fmt.relativeTime(-2, "day");

  return (
    <PackageDemo>
      <div class="pkg-form" data-wide="">
        <ToggleGroup label="Language" value={router.locale} onValueChange={setLocale}>
          <ToggleItem value="en">English</ToggleItem>
          <ToggleItem value="fr">Français</ToggleItem>
          <ToggleItem value="ja">日本語</ToggleItem>
          <ToggleItem value="ar">العربية</ToggleItem>
        </ToggleGroup>
        <div class="pkg-receipt" lang={router.locale} dir={router.locale === "ar" ? "rtl" : "ltr"}>
          <p class="pkg-hello">{t("greeting", { name: "Ada" })}</p>
          <p class="pkg-quiet">{items()}</p>
          <dl>
            <div>
              <dt>{t("cart.items", { count: count })}</dt>
              <dd class="pkg-count">
                <IconButton label="Remove an item" size="sm" variant="outline" disabled={count === 0} onclick={() => { count = count - 1; }}><Sign d="M3 8h10" /></IconButton>
                <span>{count}</span>
                <IconButton label="Add an item" size="sm" variant="outline" onclick={() => { count = count + 1; }}><Sign d="M8 3v10M3 8h10" /></IconButton>
              </dd>
            </div>
            <div><dt>{t("total")}</dt><dd>{money()}</dd></div>
            <div><dt>{t("placed", { when: placedWhen() })}</dt><dd>{fmt.date(ORDER_DATE, { dateStyle: "medium" })}</dd></div>
            <div><dt>{t("ships", { days: 3 })}</dt></div>
          </dl>
        </div>
      </div>
    </PackageDemo>
  );
}

function Sign({ d }) {
  return <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d={d} /></svg>;
}
