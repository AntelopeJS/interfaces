import assert from "node:assert/strict";
import { test } from "node:test";

import { exists, interfaceFolders, readJson } from "./helpers/read.mjs";

const SOURCE_TYPES = ["local", "git", "package", "local-folder"];
const PACKAGE_MANAGERS = ["npm", "yarn", "pnpm"];

/**
 * @param {unknown} value
 * @returns {value is string}
 */
function isText(value) {
  return typeof value === "string";
}

/**
 * @param {unknown} value
 * @returns {value is unknown[]}
 */
function isList(value) {
  return Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * @param {string} at
 * @param {unknown} value
 * @returns {string}
 */
function text(at, value) {
  assert.ok(isText(value), `${at} must be a string`);
  return value;
}

/**
 * @param {string} at
 * @param {unknown} value
 */
function optionalText(at, value) {
  assert.ok(value === undefined || isText(value), `${at} must be a string`);
}

/**
 * @param {string} at
 * @param {unknown} value
 * @returns {unknown[]}
 */
function list(at, value) {
  assert.ok(isList(value), `${at} must be a list`);
  return value;
}

/**
 * @param {string} at
 * @param {unknown} value
 * @returns {Record<string, unknown>}
 */
function record(at, value) {
  assert.ok(isRecord(value), `${at} must be an object`);
  return value;
}

/**
 * Checks a template of `manifest.json` against what `ajs module init` decodes.
 * @param {string} at
 * @param {unknown} value
 */
function checkTemplate(at, value) {
  const template = record(at, value);
  for (const field of ["name", "repository", "branch"]) {
    text(`${at}.${field}`, template[field]);
  }
  optionalText(`${at}.description`, template.description);
  const { install, packageManager, nextSteps = [] } = template;
  assert.ok(
    install === undefined || install === true || install === false,
    `${at}.install must be true or false`,
  );
  assert.ok(
    packageManager === undefined ||
      PACKAGE_MANAGERS.some((name) => name === packageManager),
    `${at}.packageManager must be one of ${PACKAGE_MANAGERS.join(", ")}`,
  );
  for (const [index, entry] of list(`${at}.nextSteps`, nextSteps).entries()) {
    const step = record(`${at}.nextSteps[${index}]`, entry);
    text(`${at}.nextSteps[${index}].command`, step.command);
    optionalText(`${at}.nextSteps[${index}].description`, step.description);
  }
}

/**
 * The catalog `ajs` reads from `manifest.json`: the package of each interface folder, the starred folders and the templates.
 * It holds the registry to more than the decoder in `@antelopejs/core` asks: every member is present and every value
 * the decoder checks has its type.
 */
function readCatalog() {
  const catalog = record("manifest.json", readJson("manifest.json"));
  for (const member of ["templates", "projectTemplates"]) {
    for (const [index, template] of list(member, catalog[member]).entries()) {
      checkTemplate(`${member}[${index}]`, template);
    }
  }
  return {
    packages: Object.entries(record("interfaces", catalog.interfaces)).map(
      ([name, folder]) => ({
        name,
        folder: text(`interfaces.${name}`, folder),
      }),
    ),
    starred: list("starredInterfaces", catalog.starredInterfaces).map(
      (folder, index) => text(`starredInterfaces[${index}]`, folder),
    ),
  };
}

/**
 * The package `interfaces/<folder>/manifest.json` describes, once its modules decode as `ajs` reads them. The registry
 * also requires the description and the package the decoder leaves optional.
 * @param {string} folder
 * @returns {string}
 */
function interfacePackage(folder) {
  const at = `interfaces/${folder}/manifest.json`;
  const manifest = record(at, readJson(at));
  text(`${at}: description`, manifest.description);
  for (const [index, entry] of list(
    `${at}: modules`,
    manifest.modules,
  ).entries()) {
    const module = record(`${at}: modules[${index}]`, entry);
    text(`${at}: modules[${index}].name`, module.name);
    const { type, id } = record(
      `${at}: modules[${index}].source`,
      module.source,
    );
    optionalText(`${at}: modules[${index}].source.id`, id);
    assert.ok(
      SOURCE_TYPES.some((source) => source === type),
      `${at}: modules[${index}].source.type must be one of ${SOURCE_TYPES.join(", ")}`,
    );
  }
  return text(`${at}: package`, manifest.package);
}

void test("every package in manifest.json maps to a folder whose manifest names that package", () => {
  for (const { name, folder } of readCatalog().packages) {
    assert.equal(
      interfacePackage(folder),
      name,
      `interfaces.${name} points at interfaces/${folder}`,
    );
  }
});

void test("every starred interface has a folder with a manifest", () => {
  for (const folder of readCatalog().starred) {
    assert.ok(
      exists(`interfaces/${folder}/manifest.json`),
      `starredInterfaces: interfaces/${folder}/manifest.json is missing`,
    );
  }
});

void test("every interface folder is listed in manifest.json and has a valid manifest", () => {
  const { packages, starred } = readCatalog();
  const listed = new Set([...packages.map(({ folder }) => folder), ...starred]);
  for (const folder of interfaceFolders()) {
    assert.ok(
      listed.has(folder),
      `interfaces/${folder} is in neither interfaces nor starredInterfaces`,
    );
    interfacePackage(folder);
  }
});
