// Files for FileUpload: does one match an `accept` list, and its size as text.

/** `accept` as in `<input type=file>`: ".pdf", "image/png", "image/*", comma-separated. */
export function accepts(file, accept) {
  const rules = String(accept ?? "").split(",").map((r) => r.trim().toLowerCase()).filter(Boolean);
  if (!rules.length) return true;
  const name = file.name.toLowerCase();
  const type = (file.type || "").toLowerCase();
  return rules.some((r) => (r.startsWith(".") ? name.endsWith(r) : r === "*/*" || (r.endsWith("/*") ? type.startsWith(r.slice(0, -1)) : type === r)));
}

const UNITS = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"];

/** 1_250_000 → "1.3 MB" (in thousands, as macOS and most file managers on the web do). */
export function formatSize(bytes, locale = "en") {
  let at = 0;
  let n = bytes;
  while (n >= 999.5 && at < UNITS.length - 1) {
    n /= 1000;
    at++;
  }
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: UNITS[at],
    unitDisplay: at ? "short" : "long",
    maximumFractionDigits: n < 10 ? 1 : 0,
  }).format(n);
}
