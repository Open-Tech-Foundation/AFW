import { fmt } from "@opentf/afw-i18n";
import { router, setLocale } from "@opentf/afw";
import { ToggleGroup, ToggleItem } from "@opentf/afw-ui";
import PackageDemo from "../../../components/PackageDemo.jsx";

// Formatters follow the active locale with no catalog needed — every value below is
// produced by `fmt.*` over the browser-native `Intl` APIs. Switch the locale and
// watch grouping, currency symbols, date order, and relative time all adapt.

const SAMPLE_DATE = new Date(Date.UTC(2026, 0, 9, 15, 30));

const LOCALES = ["en-US", "fr-FR", "de-DE", "ja-JP", "ar-EG"];

export default function FormatMini() {
  return (
    <PackageDemo>
      <div class="pkg-form" data-wide="">
        <ToggleGroup label="Language" value={router.locale} onValueChange={setLocale}>
          {LOCALES.map((locale) => <ToggleItem value={locale}>{locale}</ToggleItem>)}
        </ToggleGroup>
        <div class="pkg-receipt">
          <dl>
            <div><dt><code>fmt.number</code></dt><dd>{fmt.number(1234567.89)}</dd></div>
            <div><dt><code>fmt.currency</code></dt><dd>{fmt.currency(1299.5, "EUR")}</dd></div>
            <div><dt><code>fmt.percent</code></dt><dd>{fmt.percent(0.426)}</dd></div>
            <div><dt><code>fmt.date</code></dt><dd>{fmt.date(SAMPLE_DATE, { dateStyle: "long" })}</dd></div>
            <div><dt><code>fmt.relativeTime</code></dt><dd>{fmt.relativeTime(-3, "hour")}</dd></div>
            <div><dt><code>fmt.list</code></dt><dd>{fmt.list(["A", "B", "C"])}</dd></div>
          </dl>
        </div>
      </div>
    </PackageDemo>
  );
}
