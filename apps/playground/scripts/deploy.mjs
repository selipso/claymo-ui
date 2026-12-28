// Builds, verifies and deploys the site to Cloudflare Pages. Run it as `npm run deploy:site` from the
// repository root; docs/deploy.md is the runbook.
//
//   --dry-run      check, build and verify, then stop before any request to Cloudflare
//   --preview      deploy to a preview URL named preview-<current branch>, not to production
//   --allow-dirty  deploy with uncommitted changes
//
// Wrangler signs in with its own login or CLOUDFLARE_API_TOKEN. This script never prints either.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  checkProductionBranch,
  checkSite,
  deployedUrl,
  DeployError,
  domainState,
  hasProject,
  latestProductionBranch,
  targetBranch,
} from "./deploy-plan.mjs";

const PROJECT = "claymo";
const PRODUCTION_BRANCH = "main";
const DOMAIN = "claymo.neocyb.org";

const app = fileURLToPath(new URL("../", import.meta.url));
const root = path.join(app, "../..");
const dist = path.join(app, "dist");

const api = cloudflareApi(process.env);

const { values: options } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false },
    preview: { type: "boolean", default: false },
    "allow-dirty": { type: "boolean", default: false },
  },
});

try {
  await main();
} catch (error) {
  if (!(error instanceof DeployError)) throw error;
  console.error(`\n${error.outcome}: ${error.message}`);
  process.exitCode = 1;
}

async function main() {
  const commit = capture("git", ["rev-parse", "HEAD"]).trim();
  const branch = capture("git", ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
  const dirty = capture("git", ["status", "--porcelain"]).trim() !== "";
  if (dirty && !options["allow-dirty"])
    throw new DeployError(
      "the working tree has uncommitted changes. Commit, or pass --allow-dirty.",
    );
  const { preview } = options;
  const target = targetBranch({ preview, branch, productionBranch: PRODUCTION_BRANCH });

  step("Check the component reference against the types");
  run("npm", ["run", "check:contracts"], root);
  step("Build the site");
  // Astro reports builds to its telemetry service otherwise; a dry run stays offline.
  run("npm", ["run", "build"], app, { ASTRO_TELEMETRY_DISABLED: "1" });
  step("Verify the output");
  verifyOutput();

  if (options["dry-run"]) {
    console.log(
      `\nDry run finished. A real run would deploy ${commit.slice(0, 7)} to the ${
        preview ? `preview branch "${target}"` : "production site"
      } of Pages project "${PROJECT}".`,
    );
    return;
  }

  step("Find the Pages project");
  const actual = await ensureProject();
  checkProductionBranch({ preview, target, expected: PRODUCTION_BRANCH, actual });
  console.log(
    actual === undefined
      ? "Its production branch cannot be read without an API token. Wrangler's report is checked after the upload."
      : `Its production branch is "${actual}".`,
  );
  step(preview ? `Deploy a preview (${target})` : "Deploy to production");
  const url = deploy({ target, commit, dirty, environment: preview ? "preview" : "production" });
  step("Check the deployment");
  await requestSite(url);
  if (preview) return;
  step(`Attach ${DOMAIN}`);
  await attachDomain();
}

function verifyOutput() {
  const required = [
    "index.html",
    "404.html",
    "sitemap-index.xml",
    "robots.txt",
    "search.json",
    "og.png",
    "_headers",
    "llms.txt",
    "docs/overview/index.html",
    "components/button/index.html",
    "components/button.md",
  ];
  const missing = required.filter((file) => !existsSync(path.join(dist, file)));
  if (missing.length) throw new DeployError(`the build has no ${missing.join(", ")}.`);

  const problems = [];
  let pages = 0;
  for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const name = path.relative(dist, file);
    if (/\.html$/.test(name)) {
      pages++;
      // Guides mention the local dev server in their text; what the page itself loads or claims to
      // be must never point there.
      const html = readFileSync(file, "utf8");
      const tag = html.match(/<(?:link|meta|script|iframe|img|source)\b[^>]*\blocalhost\b[^>]*>/i);
      if (tag) problems.push(`${name}: ${tag[0].slice(0, 160)}`);
    } else if (/\.xml$/.test(name)) {
      const xml = readFileSync(file, "utf8");
      if (xml.includes("localhost")) problems.push(`${name} lists localhost URLs`);
      if (/\/(?:examples|preview)\//.test(xml)) problems.push(`${name} lists preview frames`);
    }
  }
  const home = readFileSync(path.join(dist, "index.html"), "utf8");
  if (!home.includes(`<link rel="canonical" href="https://${DOMAIN}/"`))
    problems.push(`index.html has no canonical link to https://${DOMAIN}/`);
  if (problems.length) throw new DeployError(`the output is wrong.\n  ${problems.join("\n  ")}`);
  console.log(`${pages} pages. Required files are present and no page loads from localhost.`);
}

/** Creates the project when it is missing. Returns its production branch, or undefined if unknown. */
async function ensureProject() {
  let exists;
  let branch;
  if (api) {
    const project = await api("");
    exists = project !== undefined;
    branch = project?.production_branch;
  } else {
    exists = hasProject(wrangler(["pages", "project", "list", "--json"]), PROJECT);
    if (exists)
      branch = latestProductionBranch(
        wrangler([
          "pages",
          "deployment",
          "list",
          "--project-name",
          PROJECT,
          "--environment",
          "production",
          "--json",
        ]),
      );
  }
  if (exists) {
    console.log(`Project "${PROJECT}" exists.`);
    return branch;
  }
  console.log(`Project "${PROJECT}" does not exist yet. Creating it.`);
  // Started by a coding agent, Wrangler creates a Workers project instead unless --force is given.
  wrangler([
    "pages",
    "project",
    "create",
    PROJECT,
    "--production-branch",
    PRODUCTION_BRANCH,
    "--force",
  ]);
  return PRODUCTION_BRANCH;
}

function deploy({ target, commit, dirty, environment }) {
  // Wrangler reports the URL as JSON lines in this file, so its console text need not be parsed.
  const reports = mkdtempSync(path.join(tmpdir(), "claymo-deploy-"));
  const report = path.join(reports, "wrangler.ndjson");
  try {
    run(
      "npx",
      [
        "wrangler",
        "pages",
        "deploy",
        dist,
        "--project-name",
        PROJECT,
        "--branch",
        target,
        "--commit-hash",
        commit,
        `--commit-dirty=${dirty}`,
      ],
      app,
      { WRANGLER_OUTPUT_FILE_PATH: report },
    );
    return deployedUrl(existsSync(report) ? readFileSync(report, "utf8") : "", environment);
  } finally {
    rmSync(reports, { recursive: true });
  }
}

async function requestSite(url) {
  await checkSite(url, {
    status: (address) =>
      fetch(address).then(
        (response) => response.status,
        (error) => error.cause?.code ?? error.message,
      ),
    wait: () => new Promise((resolve) => setTimeout(resolve, 3000)),
  });
  console.log(`${url} answers as expected.`);
}

async function attachDomain() {
  if (!api) {
    console.log(
      `CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are not both set, so do this once by hand:\n` +
        `  Cloudflare dashboard > Workers & Pages > ${PROJECT} > Custom domains > Set up a custom domain > ${DOMAIN}`,
    );
    return;
  }
  const outcome = "Deployed, but Cloudflare refused the custom domain request";
  const domain =
    (await api(`/domains/${DOMAIN}`, { outcome })) ??
    (await api("/domains", { body: { name: DOMAIN }, outcome }));
  if (domainState(domain) === "active") return requestSite(`https://${DOMAIN}`);
  const { subdomain } = await api("", { outcome });
  console.log(
    `${DOMAIN} is attached and its status is "${domain.status}". It becomes active once DNS has:\n` +
      `  CNAME  claymo  ${subdomain}  (proxied), in the neocyb.org zone\n` +
      `Then run: curl -I https://${DOMAIN}/`,
  );
}

/** Requests below this Pages project, or undefined without credentials. */
function cloudflareApi({ CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account }) {
  if (!token || !account) return undefined;
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${PROJECT}`;
  /**
   * A body makes it a POST. Reading something that does not exist resolves to undefined.
   * @param {string} route @param {{ body?: object, outcome?: string }} [options]
   */
  return async (route, { body, outcome } = {}) => {
    const response = await fetch(base + route, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    if (response.status === 404 && !body) return undefined;
    const answer = await response.json();
    if (answer.success) return answer.result;
    throw new DeployError(
      answer.errors.map(({ code, message }) => `${message} (${code})`).join("; "),
      outcome,
    );
  };
}

function step(title) {
  console.log(`\n== ${title}`);
}

function run(command, args, cwd, env = {}) {
  const { status, error } = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  if (error) throw error;
  if (status !== 0) throw new DeployError(`"${command} ${args.slice(0, 3).join(" ")}" failed.`);
}

function capture(command, args) {
  const { status, stdout, stderr, error } = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (error) throw error;
  if (status !== 0) throw new DeployError(stderr.trim() || `"${command} ${args[0]}" failed.`);
  return stdout;
}

function wrangler(args) {
  const { status, stdout, error } = spawnSync("npx", ["wrangler", ...args], {
    cwd: app,
    encoding: "utf8",
    stdio: ["inherit", "pipe", "inherit"],
  });
  if (error) throw error;
  if (status !== 0)
    throw new DeployError(
      `"wrangler ${args.slice(0, 3).join(" ")}" failed. Sign in with "npx wrangler login" or set CLOUDFLARE_API_TOKEN.`,
    );
  return stdout;
}
