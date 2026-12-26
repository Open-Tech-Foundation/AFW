import { isGroupSegment } from "./route-url.js";
import { dirname, relative } from "./host.js";

import { exists, readText } from "./host.js";

import { readFrontmatter } from "./frontmatter.js";

const PAGE_RE = /(^|[\\/])page\.(mdx|md|[jt]sx)$/;
const MD_RE = /\.(mdx|md)$/;

function abs(baseUrl, path) {
  return baseUrl.replace(/\/+$/, "") + (path === "/" ? "/" : path);
}

function routePath(appDir, file) {
  const rel = relative(appDir, file).split(/[\\/]/).join("/");
  if (!PAGE_RE.test(rel)) return null;
  const dir = dirname(rel).split(/[\\/]/).join("/");
  if (dir === ".") return "/";
  const segments = dir.split("/");
  if (segments.some((seg) => seg.startsWith("_") || seg.startsWith(".") || seg.includes("["))) {
    return null;
  }
  return "/" + segments.filter((seg) => !isGroupSegment(seg)).join("/");
}

function humanize(seg) {
  return seg.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

async function titleFor(file, path) {
  const fm = MD_RE.test(file) ? await readFrontmatter(file) : {};
  if (fm.title) return String(fm.title);
  if (path === "/") return "Home";
  return humanize(path.split("/").filter(Boolean).at(-1) ?? "Home");
}

async function descriptionFor(file) {
  const fm = MD_RE.test(file) ? await readFrontmatter(file) : {};
  return fm.description ? String(fm.description) : "";
}

function stripFrontmatter(source) {
  return source.replace(/^﻿?---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
}

function stripMdxBoilerplate(source) {
  const lines = stripFrontmatter(source).split(/\r?\n/);
  const out = [];
  let inFence = false;
  for (const line of lines) {
    if (/^```/.test(line.trim())) inFence = !inFence;
    if (!inFence && /^\s*import\s/.test(line)) continue;
    if (!inFence && /^\s*export\s+(const|let|var|default)\s/.test(line)) continue;
    out.push(line);
  }
  return out.join("\n").trim();
}

const under = (path, dir) => path === dir || path.startsWith(`${dir}/`);

function sectionFor(path, blogDir = "blog") {
  if (path === "/") return "Start Here";
  if (under(path, `/${blogDir}`)) return "Blog";
  if (under(path, "/docs")) return "Documentation";
  if (under(path, "/api")) return "API Reference";
  return "Other Routes";
}

async function pageRecords({ appDir, pages = [], baseUrl }) {
  const records = await Promise.all(
    pages
      .filter((file) => PAGE_RE.test(file))
      .map(async (file) => {
        const path = routePath(appDir, file);
        if (!path) return null;
        return {
          file,
          path,
          url: abs(baseUrl, path),
          title: await titleFor(file, path),
          description: await descriptionFor(file),
          markdown:
            MD_RE.test(file) && (await exists(file)) ? stripMdxBoilerplate(await readText(file)) : "",
        };
      }),
  );
  return records
    .filter(Boolean)
    .sort((a, b) => {
      if (a.path === "/") return -1;
      if (b.path === "/") return 1;
      return a.path.localeCompare(b.path);
    });
}

function grouped(records, blogDir) {
  const out = new Map();
  for (const record of records) {
    const section = sectionFor(record.path, blogDir);
    if (!out.has(section)) out.set(section, []);
    out.get(section).push(record);
  }
  return out;
}

/**
 * The site's own one-line description for the `> …` summary line — never a
 * framework-authored blurb. In order: an explicit `docs.description`, the site-wide
 * description resolved from the app's metadata (root layout / home route), the home
 * page's own frontmatter description, the blog feed description, and finally a plain
 * sentence built from the site title.
 */
function siteDescriptionFor({ config, siteDescription, records, title }) {
  return (
    config?.docs?.description ||
    siteDescription ||
    records.find((record) => record.path === "/")?.description ||
    config?.blog?.description ||
    `Documentation for ${title}.`
  );
}

const SECTION_ORDER = ["Start Here", "Documentation", "API Reference", "Other Routes", "Blog"];

// Posts are dated and not kept up to date like the documentation, so they are what a model
// can skip: links under "Optional", and not in the full file. On a site with nothing else
// written, they are the content.
const isBlogOnly = (records, blogDir) =>
  !records.some((record) => record.markdown && record.path !== "/" && sectionFor(record.path, blogDir) !== "Blog");

export async function renderLlmsTxt({ appDir, pages = [], baseUrl, config = {}, siteDescription = "" } = {}) {
  const title = config?.docs?.title || "AFW";
  const records = await pageRecords({ appDir, pages, baseUrl });
  const description = siteDescriptionFor({ config, siteDescription, records, title });
  const lines = [
    `# ${title}`,
    "",
    `> ${description}`,
    "",
    `This file is a curated entry point for language models. For full page content, see [llms-full.txt](${abs(baseUrl, "/llms-full.txt")}).`,
    "",
  ];

  const groups = grouped(records, config?.blog?.dir);
  const link = (item) => `- [${item.title}](${item.url})${item.description ? `: ${item.description}` : ""}`;
  const optional = isBlogOnly(records, config?.blog?.dir) ? [] : (groups.get("Blog") ?? []);
  for (const section of SECTION_ORDER) {
    const items = groups.get(section);
    if (!items?.length || items === optional) continue;
    lines.push(`## ${section}`, "", ...items.map(link), "");
  }

  if (config?.blog || optional.length) lines.push("## Optional", "", ...optional.map(link));
  if (config?.blog) {
    lines.push(`- [RSS feed](${abs(baseUrl, `/${config.blog.dir ?? "blog"}/rss.xml`)}): Blog feed in RSS 2.0 format.`);
    lines.push(`- [Atom feed](${abs(baseUrl, `/${config.blog.dir ?? "blog"}/atom.xml`)}): Blog feed in Atom 1.0 format.`);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export async function renderLlmsFullTxt({ appDir, pages = [], baseUrl, config = {} } = {}) {
  const title = config?.docs?.title || "AFW";
  const records = (await pageRecords({ appDir, pages, baseUrl })).filter((record) => record.markdown);
  const lines = [
    `# ${title} Full Documentation`,
    "",
    `Generated from filesystem routes for ${baseUrl.replace(/\/+$/, "")}.`,
    "",
  ];

  const groups = grouped(records, config?.blog?.dir);
  if (!isBlogOnly(records, config?.blog?.dir)) groups.delete("Blog");
  for (const record of SECTION_ORDER.flatMap((section) => groups.get(section) ?? [])) {
    lines.push(`# ${record.title}`, "");
    lines.push(`URL: ${record.url}`);
    if (record.description) lines.push(`Description: ${record.description}`);
    lines.push("");
    // The page's own title is the heading above; its sections (`##`) belong under it.
    lines.push(record.markdown.replace(/^# .*\n*/, ""));
    lines.push("");
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
