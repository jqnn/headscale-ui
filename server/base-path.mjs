/**
 * Next writes the base path into its files at build time. So that a finished
 * image still runs under any path, it is built with a placeholder that is
 * replaced on startup.
 *
 *   node server/base-path.mjs   remembers the templates, once at build time
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const PLACEHOLDER = "/__hsui_base__";
const TEMPLATES = ".base-path";
const CURRENT = join(TEMPLATES, "current");

/**
 * In regular expressions the slash is written as "\/", in JSON of those as
 * "\\/". The base path is then written the same way.
 * @param {string} text
 * @param {string} base
 */
export const fill = (text, base) =>
  text.replace(/(\\*)\/__hsui_base__/g, (_, /** @type {string} */ escape) =>
    base.replaceAll("/", `${escape}/`),
  );

/**
 * @param {string} dir
 * @returns {string[]}
 */
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory())
      return ["node_modules", TEMPLATES].includes(entry.name)
        ? []
        : files(path);
    return /\.(js|json|html|rsc|css|txt|body|meta)$/.test(entry.name)
      ? [path]
      : [];
  });

/** @param {string} root */
export function prepare(root) {
  const found = files(root)
    .map((file) => file.slice(root.length + 1))
    .filter((file) =>
      readFileSync(join(root, file), "utf8").includes(PLACEHOLDER.slice(1)),
    );
  for (const file of found) {
    const copy = join(root, TEMPLATES, "files", file);
    mkdirSync(dirname(copy), { recursive: true });
    cpSync(join(root, file), copy);
  }
  apply(root, "");
  return found.length;
}

/**
 * Without a base path there is nothing to do, the image is stored that way. It
 * therefore also runs with a read-only file system.
 * @param {string} root
 * @param {string} base
 */
export function apply(root, base) {
  const templates = join(root, TEMPLATES, "files");
  if (!existsSync(templates)) return;
  const current = join(root, CURRENT);
  if (existsSync(current) && readFileSync(current, "utf8") === base) return;
  // Only noted afterwards: if replacing is interrupted, it starts over.
  for (const entry of readdirSync(templates, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const template = join(entry.parentPath, entry.name);
    writeFileSync(
      join(root, template.slice(templates.length + 1)),
      fill(readFileSync(template, "utf8"), base),
    );
  }
  writeFileSync(current, base);
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log(`${prepare(process.cwd())} files contain the base path`);
