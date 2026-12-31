// The list on /packages: one row per package, with a sample of what it does. The samples are
// `inert`: they are there to look at, and the row is the one link.
import { Link } from "@opentf/afw";
import { Badge, Button, Field, Rating, Switch, TextField, TreeView } from "@opentf/afw-ui";

function Package({ name, href, description, children }) {
  return (
    <article class="pkg-row">
      <div class="pkg-row-inner">
        <div class="pkg-row-text">
          <h2 class="pkg-row-name"><Link href={href}>{name}</Link></h2>
          <p>{description}</p>
        </div>
        <div class="pkg-row-stage ui-demo-stage" inert>{children}</div>
      </div>
    </article>
  );
}

const RECEIPTS = [
  { lang: "en", items: "3 items", total: "$1,299.50" },
  { lang: "fr", items: "3 articles", total: "1 299,50 €" },
  { lang: "ja", items: "商品3点", total: "¥129,950" },
  { lang: "ar", items: "3 عناصر", total: "1,299.50 ر.س", rtl: true },
];

const PAGES = [
  { id: "docs", label: "app/docs", children: [{ id: "start", label: "getting-started.mdx" }, { id: "theme", label: "theming.mdx" }, { id: "api", label: "api.mdx" }] },
];

export default function PackageList() {
  return (
    <div class="pkg-list">
      <Package name="afw-ui" href="/ui" description="Accessible components, from buttons to data tables. Use the ready theme, or style them yourself with Tailwind CSS.">
        <div class="pkg-sample-ui">
          <Button variant="filled">Save changes</Button>
          <Button variant="outline">Cancel</Button>
          <Switch checked>Email alerts</Switch>
          <Rating label="Rating" value={4} />
          <Badge tone="success" dot>Active</Badge>
        </div>
      </Package>
      <Package name="afw-form" href="/packages/afw-form" description="Forms that keep track of values, errors and what has changed, with nested fields and your choice of validation.">
        <div class="pkg-sample-form">
          <Field label="Email" error="Enter an email address, like ada@example.com"><TextField value="ada@" /></Field>
        </div>
      </Package>
      <Package name="afw-i18n" href="/packages/afw-i18n" description="Translations, plurals, dates and prices for each language, with the language in the page's address.">
        <ul class="pkg-sample-i18n">
          {RECEIPTS.map((r) => <li lang={r.lang} dir={r.rtl ? "rtl" : "ltr"}><span>{r.items}</span><strong>{r.total}</strong></li>)}
        </ul>
      </Package>
      <Package name="afw-test" href="/packages/afw-test" description="Render a component, use it as a person would, and check what is on the page.">
        <div class="pkg-sample-test">
          <code>getByRole("button").click()</code>
          <ul><li>increments on click</li><li>keeps the count after a reload</li><li>announces the new count</li></ul>
        </div>
      </Package>
      <Package name="afw-docs" href="/packages/afw-docs" description="Turns a folder of Markdown into a documentation site with navigation and search. This site is made with it.">
        <div class="pkg-sample-docs"><TreeView label="Pages" items={PAGES} defaultExpanded={["docs"]} selected="start" /></div>
      </Package>
    </div>
  );
}
