import { existsSync, readdirSync, readFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);

/**
 * Parses the JSON file at `path`, relative to the repository root.
 * @param {string} path
 * @returns {unknown}
 */
export function readJson(path) {
  return JSON.parse(readFileSync(new URL(path, root), "utf8"));
}

/**
 * Whether `path`, relative to the repository root, exists.
 * @param {string} path
 * @returns {boolean}
 */
export function exists(path) {
  return existsSync(new URL(path, root));
}

/**
 * The names of the folders under `interfaces/`.
 * @returns {string[]}
 */
export function interfaceFolders() {
  return readdirSync(new URL("interfaces/", root), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}
