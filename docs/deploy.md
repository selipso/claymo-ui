# Deploy the site

The playground is a static Astro build served by Cloudflare Pages at <https://claymo.neocyb.org>. Use the Cloudflare CLI (`cf`) to check the project and manage the custom domain and DNS. Use `npm run deploy:site` to publish the files. It runs Wrangler to upload `apps/playground/dist`, including `_headers` and `_redirects`. `cf pages deployments create` expects an asset manifest for Direct Upload, not a local directory.

## Deploy to production

**Purpose:** publish the current commit.

**Preconditions:**

- `npm install` has run, and the working tree is clean.
- Sign in with `cf auth login`. The upload script also needs `npx wrangler login` or `CLOUDFLARE_API_TOKEN`. Use the same account for both.
- Publishing requires Pages edit access. First-time DNS setup also requires DNS edit access for `neocyb.org`.

**Steps:**

1. `npm run deploy:site -- --dry-run` checks the reference, builds the site and verifies the output. It sends nothing to Cloudflare and turns off Astro's build telemetry.
2. `npm run deploy:site` repeats those checks, creates the Pages project if this is the first deployment, checks that its production branch is `main`, uploads the build, and requests the new URL.
3. Run `cf pages get claymo` and check that `production_branch` is `main` and `canonical_deployment.url` matches the upload. On first deployment, follow the domain setup below.

**Verify:** the script ends with `<url> answers as expected.` Then:

- `curl -I https://claymo.neocyb.org/` returns 200 and a `content-security-policy` header.
- `curl -I https://claymo.neocyb.org/no-such-page/` returns 404.
- Open a component page: the preview reacts to its controls, which shows that the frames load under the security headers.

**Rollback:** Cloudflare dashboard > Workers & Pages > claymo > Deployments, choose the last good production deployment, then Rollback to this deployment. It takes effect at once and needs no build.

## Set up the domain once

Check what already exists. The upload script requests the domain automatically when both `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are set.

```sh
cf pages domains list --project-name claymo
cf dns records list -z neocyb.org --name claymo.neocyb.org
```

If the domain is absent from Pages, attach it **before** creating the DNS record:

```sh
cf pages domains create claymo --name claymo.neocyb.org
```

Only if the hostname has no DNS record, add the proxied CNAME. If a different record exists, stop and check what it serves.

```sh
cf dns records create -z neocyb.org --body '{"type":"CNAME","name":"claymo.neocyb.org","content":"claymo.pages.dev","proxied":true,"ttl":1}'
```

Run `cf pages domains list --project-name claymo` again. Once the status is `active`, verify HTTPS as above.

## Deploy a preview

**Purpose:** share a branch before it goes live.

**Preconditions:** as for production, without the domain.

**Steps:**

1. `npm run deploy:site -- --preview` deploys to a URL named after the current git branch, with the prefix `preview-`. The prefix keeps a preview from ever matching the production branch. Add `--allow-dirty` to include uncommitted changes.

**Verify:** the script prints the URL after requesting it. Production still shows the previous version.

**Rollback:** none needed. Delete the deployment in the dashboard if it should not stay reachable.

## Try the production build locally

**Purpose:** see the build with the real headers, redirects and 404 page.

**Preconditions:** `npm install` has run. No Cloudflare account is needed.

**Steps:**

1. `npm run preview:site` builds the site and serves it with Wrangler, by default at `http://localhost:8788`.

**Verify:** the terminal lists the parsed header rules, and the browser console shows no content security policy errors.

**Rollback:** stop the process.

## Update the share image

`apps/playground/public/og.png` and the PNG icons are drawn from the live landing page and `favicon.svg`. After changing either, start the playground with `npm start`, run `node apps/playground/scripts/render-images.mjs`, and commit the files.

## Common failures

| Message                                          | Cause and fix                                                                                                                                                                                                     |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `the working tree has uncommitted changes`       | Commit first. For a preview, `--allow-dirty` is fine.                                                                                                                                                             |
| `"wrangler pages project list" failed`           | Wrangler is not signed in, or the token lacks the Pages permission.                                                                                                                                               |
| `the output is wrong`                            | A page loads something from localhost, or the sitemap lists preview frames. The message names the file.                                                                                                           |
| `the Pages project publishes "x" as production`  | The production branch was changed. Set it to `main` under Settings > Branch control. With the two `CLOUDFLARE_` variables set this is read from the project; without them, from its newest production deployment. |
| `Deployed to the wrong environment`              | Wrangler reported another environment than the one asked for. If it says production, roll back as above.                                                                                                          |
| `claymo.neocyb.org is not served`                | Cloudflare blocked or deactivated the domain, or could not validate it. The message repeats its reason.                                                                                                           |
| The domain stays `pending`                       | The `claymo` CNAME record is missing from the `neocyb.org` zone. The script prints its target.                                                                                                                    |
| A frame or script is blocked in the console only | The Content-Security-Policy in `public/_headers` does not allow it. Everything the site loads comes from its own origin; add the file to `public/`.                                                               |
