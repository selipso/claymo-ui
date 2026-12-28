import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkProductionBranch,
  checkSite,
  deployedUrl,
  domainState,
  hasProject,
  latestProductionBranch,
  targetBranch,
} from "./deploy-plan.mjs";

const productionBranch = "main";

test("a preview never uses a name that could be the production branch", () => {
  for (const branch of ["main", "release", "HEAD"]) {
    const target = targetBranch({ preview: true, branch, productionBranch });
    assert.match(target, /^preview/);
    // Whatever branch the project publishes, the one checked out here does not match it.
    assert.notEqual(target, branch);
  }
  assert.equal(targetBranch({ preview: false, branch: "feature", productionBranch }), "main");
});

test("a project with another production branch is refused before the upload", () => {
  const check = (preview, target, actual) => () =>
    checkProductionBranch({ preview, target, expected: productionBranch, actual });
  assert.doesNotThrow(check(false, "main", "main"));
  assert.throws(check(false, "main", "release"), /publishes "release" as production/);
  assert.throws(check(true, "preview-release", "release"), /Branch control/);
  assert.throws(check(true, "preview-x", "preview-x"), /would go live/);
  // Not readable without a token: the prefix and the report afterwards cover it.
  assert.doesNotThrow(check(true, "preview-x", undefined));
});

test("reads Wrangler's project and deployment lists", () => {
  const projects = JSON.stringify([{ "Project Name": "claymo-old" }, { "Project Name": "claymo" }]);
  assert.equal(hasProject(projects, "claymo"), true);
  assert.equal(hasProject(projects, "clay"), false);
  assert.equal(hasProject("[]", "claymo"), false);
  assert.throws(() => hasProject("You are not logged in", "claymo"), /did not print JSON/);

  const deployments = [
    { Environment: "Preview", Branch: "preview-x" },
    { Environment: "Production", Branch: "release" },
    { Environment: "Production", Branch: "main" },
  ];
  assert.equal(latestProductionBranch(JSON.stringify(deployments)), "release");
  assert.equal(latestProductionBranch("[]"), undefined);
});

test("takes the URL from the detailed report and checks its environment", () => {
  const report = (environment) =>
    [
      { type: "wrangler-session" },
      { type: "pages-deploy", url: "https://a.claymo.pages.dev" },
      {
        type: "pages-deploy-detailed",
        url: "https://a.claymo.pages.dev",
        environment,
        production_branch: "release",
      },
    ]
      .map((line) => `${JSON.stringify(line)}\n`)
      .join("");
  assert.equal(deployedUrl(report("preview"), "preview"), "https://a.claymo.pages.dev");
  assert.throws(() => deployedUrl(report("production"), "preview"), /Roll production back/);
  assert.throws(() => deployedUrl(report("preview"), "production"), /did not change/);
  assert.throws(() => deployedUrl("", "production"), /without reporting a URL/);
});

test("only a domain Cloudflare is still working on counts as waiting", () => {
  const name = "claymo.example";
  assert.equal(domainState({ name, status: "active" }), "active");
  for (const status of ["pending", "initializing"])
    assert.equal(domainState({ name, status }), "waiting");
  for (const status of ["blocked", "error", "deactivated", "something-new"])
    assert.throws(() => domainState({ name, status }), new RegExp(`"${status}"`));
  assert.throws(
    () =>
      domainState({
        name,
        status: "error",
        validation_data: { error_message: "CAA record forbids issuance." },
        verification_data: { error_message: "CNAME not found." },
      }),
    /CAA record forbids issuance\. CNAME not found\./,
  );
});

test("the site check retries, then names the address that failed", async () => {
  let waits = 0;
  const wait = async () => void waits++;
  let requests = 0;
  // Unreachable, then missing, then up.
  const status = async ({ pathname }) => {
    requests++;
    if (requests === 1) return "ENOTFOUND";
    if (requests === 2) return 404;
    return pathname === "/no-such-page/" ? 404 : 200;
  };
  await checkSite("https://a.claymo.pages.dev", { status, wait });
  assert.equal(waits, 2);

  await assert.rejects(
    checkSite("https://a.claymo.pages.dev", { status: async () => 200, wait, attempts: 2 }),
    /https:\/\/a\.claymo\.pages\.dev\/no-such-page\/ answered 200, expected 404/,
  );
});
