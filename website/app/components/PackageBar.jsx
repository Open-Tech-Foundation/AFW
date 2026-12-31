// Under a package's title: the command that installs it, and where to go from here.
import { Link } from "@opentf/afw";
import { CopyButton } from "@opentf/afw-ui";

const REPO = "https://github.com/Open-Tech-Foundation/afw/blob/main/packages";

export default function PackageBar({ name, dev = false }) {
  const command = `pnpm add ${dev ? "-D " : ""}@opentf/${name}`;
  return (
    <div class="pkg-bar">
      <div class="pkg-install">
        <code>{command}</code>
        <CopyButton text={command} label="Copy the install command" size="sm" />
      </div>
      <nav class="pkg-links" aria-label={`More about ${name}`}>
        <Link href={`/packages/${name}/api`}>API reference</Link>
        <a href={`https://www.npmjs.com/package/@opentf/${name}`} target="_blank" rel="noreferrer">npm</a>
        <a href={`${REPO}/${name}/CHANGELOG.md`} target="_blank" rel="noreferrer">Changelog</a>
      </nav>
    </div>
  );
}
