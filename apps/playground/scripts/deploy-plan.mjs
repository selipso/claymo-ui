// The decisions of deploy.mjs, without its side effects: no process, file or network access except
// through what a caller passes in. Tested in deploy-plan.test.mjs.

export class DeployError extends Error {
  /** @param {string} message @param {string} [outcome] What the person at the terminal has now. */
  constructor(message, outcome = "Not deployed") {
    super(message);
    this.outcome = outcome;
  }
}

/**
 * The branch name given to Pages. A preview always gets a prefix: Pages publishes to production when
 * the name equals the project's production branch, which may not be known here.
 * @param {{ preview: boolean, branch: string, productionBranch: string }} input
 */
export function targetBranch({ preview, branch, productionBranch }) {
  if (!preview) return productionBranch;
  // A detached checkout has no branch name.
  return branch === "HEAD" ? "preview" : `preview-${branch}`;
}

/**
 * Refuses a deployment that Pages would send to the wrong environment.
 * @param {{ preview: boolean, target: string, expected: string, actual: string | undefined }} input
 *   `actual` is the project's production branch, undefined when it could not be read.
 */
export function checkProductionBranch({ preview, target, expected, actual }) {
  if (actual === undefined) return;
  if (preview && target === actual)
    throw new DeployError(
      `the preview branch "${target}" is the production branch of the Pages project, so this would go live. Deploy from another branch.`,
    );
  if (actual !== expected)
    throw new DeployError(
      `the Pages project publishes "${actual}" as production, but this script deploys "${expected}". Set the production branch to "${expected}" in the project's settings under Branch control.`,
    );
}

/**
 * Whether `wrangler pages project list --json` names the project.
 * @param {string} json @param {string} project
 */
export function hasProject(json, project) {
  return parseList(json, "wrangler pages project list").some(
    (entry) => entry["Project Name"] === project,
  );
}

/**
 * Branch of the newest production deployment in `wrangler pages deployment list --json`. The project
 * list has no production branch, so without an API token this is the best evidence there is.
 * @param {string} json
 * @returns {string | undefined}
 */
export function latestProductionBranch(json) {
  return parseList(json, "wrangler pages deployment list").find(
    ({ Environment }) => Environment === "Production",
  )?.Branch;
}

/** @param {string} json @param {string} source @returns {Record<string, string>[]} */
function parseList(json, source) {
  let list;
  try {
    list = JSON.parse(json);
  } catch {
    throw new DeployError(`"${source} --json" did not print JSON.`);
  }
  if (!Array.isArray(list)) throw new DeployError(`"${source} --json" did not print a list.`);
  return list;
}

/**
 * Reads Wrangler's WRANGLER_OUTPUT_FILE_PATH report and checks where the deployment went.
 * @param {string} ndjson @param {"production" | "preview"} expected
 * @returns {string} The deployment's URL.
 */
export function deployedUrl(ndjson, expected) {
  const report = ndjson
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line))
    .find(({ type }) => type === "pages-deploy-detailed");
  if (!report?.url)
    throw new DeployError(
      "Wrangler finished without reporting a URL. Look at the project's deployments in the dashboard.",
      "Deployed, but not confirmed",
    );
  if (report.environment !== expected)
    throw new DeployError(
      `${report.url} went to ${report.environment}, not ${expected}. The project's production branch is "${report.production_branch}". ${
        report.environment === "production"
          ? "Roll production back in the dashboard now."
          : "The live site did not change."
      }`,
      "Deployed to the wrong environment",
    );
  return report.url;
}

/**
 * What the status of a custom domain means. Throws for the states Cloudflare does not leave without
 * help: blocked, error, deactivated and any added later.
 * @param {{ name: string, status: string, validation_data?: { error_message?: string }, verification_data?: { error_message?: string } }} domain
 * @returns {"active" | "waiting"}
 */
export function domainState({ name, status, validation_data, verification_data }) {
  if (status === "active") return "active";
  if (status === "pending" || status === "initializing") return "waiting";
  const reasons = [validation_data?.error_message, verification_data?.error_message].filter(
    Boolean,
  );
  throw new DeployError(
    `its status is "${status}". ${reasons.join(" ") || "The project's Custom domains page in the dashboard has the reason."}`,
    `Deployed, but ${name} is not served`,
  );
}

/** Pages every deployment must answer, and one it must not have. */
const expectedAnswers = /** @type {const} */ ([
  ["/", 200],
  ["/components/button/", 200],
  ["/sitemap-index.xml", 200],
  ["/no-such-page/", 404],
]);

/**
 * Requests the deployment until it answers as expected; a new one takes a few seconds to appear
 * everywhere.
 * @param {string} url
 * @param {{ status: (url: URL) => Promise<number | string>, wait: () => Promise<void>, attempts?: number }} io
 *   `status` resolves to the HTTP status, or to a word for a failed connection.
 */
export async function checkSite(url, { status, wait, attempts = 8 }) {
  for (const [route, expected] of expectedAnswers) {
    const address = new URL(route, url);
    let last;
    for (let attempt = 0; attempt < attempts && last !== expected; attempt++) {
      if (attempt) await wait();
      last = await status(address);
    }
    if (last !== expected)
      throw new DeployError(
        `${address} answered ${last}, expected ${expected}.`,
        "Deployed, but the check failed",
      );
  }
}
