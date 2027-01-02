import { readFileSync } from "node:fs";
import path from "node:path";
import { frameworks } from "@claymo/core/reference";

/** @typedef {{ dependencies?: Record<string, string>, devDependencies?: Record<string, string> }} Manifest */

/**
 * The Claymo bridge a project uses, from its package.json dependencies, or undefined when unclear.
 * An installed bridge wins; otherwise prefer app frameworks over island dependencies.
 * @param {Manifest} manifest
 * @returns {import("@claymo/core/reference").Framework | undefined}
 */
export function detectFramework(manifest) {
  const deps = { ...manifest.dependencies, ...manifest.devDependencies };
  const bridges = frameworks.filter((name) => `@claymo/${name}` in deps);
  if (bridges.length === 1) return bridges[0];
  if ("@sveltejs/kit" in deps) return "svelte";
  if ("@solidjs/start" in deps) return "solid";
  if ("astro" in deps) return "astro";
  if ("svelte" in deps) return "svelte";
  if ("solid-js" in deps || "@solidjs/web" in deps) return "solid";
  return undefined;
}

/** Detects whether an Astro project depends on Svelte or the Claymo Svelte bridge.
 * @param {Manifest} manifest
 */
export function detectSvelteIslands(manifest) {
  if (detectFramework(manifest) !== "astro") return false;
  return [manifest.dependencies, manifest.devDependencies].some(
    (deps) => deps && ("svelte" in deps || "@claymo/svelte" in deps),
  );
}

/**
 * Reads installed `@claymo/*` package versions from node_modules when present, falling back to
 * the declared version ranges in package.json.
 * @param {Manifest} manifest
 * @param {string} [dir]
 * @returns {Record<string, string>}
 */
export function detectInstalledVersions(manifest, dir) {
  const deps = { ...manifest.dependencies, ...manifest.devDependencies };
  /** @type {Record<string, string>} */
  const versions = {};
  for (const [name, spec] of Object.entries(deps)) {
    if (!name.startsWith("@claymo/") || typeof spec !== "string") continue;
    let resolved;
    if (dir) {
      try {
        const pkg = JSON.parse(
          readFileSync(path.join(dir, "node_modules", ...name.split("/"), "package.json"), "utf8"),
        );
        if (typeof pkg.version === "string") resolved = pkg.version;
      } catch {
        // Fall back to package.json spec when node_modules is absent.
      }
    }
    versions[name] = resolved ?? spec;
  }
  return versions;
}

/**
 * Parses a leading `major.minor.patch` triple from a semver string or range (`^0.4.0`, `0.4.0`).
 * @param {string} value
 * @returns {[number, number, number] | undefined}
 */
export function parseSemver(value) {
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(value);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined;
}

/**
 * Compares installed `@claymo/*` versions against the running MCP server version and returns
 * human-readable drift warnings when any installed package is older or newer.
 * @param {Record<string, string>} installedVersions
 * @param {string} serverVersion
 * @returns {string[]}
 */
export function versionWarnings(installedVersions, serverVersion) {
  const server = parseSemver(serverVersion);
  if (!server) return [];
  /** @type {string[]} */
  const warnings = [];
  for (const [pkg, raw] of Object.entries(installedVersions)) {
    const installed = parseSemver(raw);
    if (!installed) continue;
    const diff = installed[0] - server[0] || installed[1] - server[1] || installed[2] - server[2];
    if (diff < 0) {
      warnings.push(
        `${pkg} is on ${raw} while @claymo/mcp is ${serverVersion}; verify newer props or upgrade before using ${serverVersion} features.`,
      );
    } else if (diff > 0) {
      warnings.push(
        `${pkg} is on ${raw}, newer than @claymo/mcp (${serverVersion}); upgrade @claymo/mcp for the latest reference.`,
      );
    }
  }
  return warnings;
}

/**
 * Detects the framework, Svelte islands, and installed `@claymo/*` versions in `dir`; a directory
 * without package.json has none.
 * @param {string} dir
 */
export function readProject(dir) {
  let source;
  try {
    source = readFileSync(path.join(dir, "package.json"), "utf8");
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT")
      return { framework: undefined, svelteIslands: false, installedVersions: {} };
    throw error;
  }
  const manifest = JSON.parse(source);
  return {
    framework: detectFramework(manifest),
    svelteIslands: detectSvelteIslands(manifest),
    installedVersions: detectInstalledVersions(manifest, dir),
  };
}
