---
repo: [hub]
mr: []
verified_at: 2026-12-22
---
# pirlo + francli: the prerelease / deploy / validate loop

Encoded as the global `dev-workflow` skill (`~/.claude/skills/dev-workflow/SKILL.md`). Facts verified 2026-11-10.

- **pirlo** (`uvx pirlo`, also `~/.local/bin/pirlo`) triggers GitLab CI for release, deploy, status, destroy.
  Project and branch come from the git checkout.
  - `release` defaults to `--version prerelease` → `X.Y.Za0+<user>`.
  - **Pinning rule** (user, 2026-11-17): a prerelease never appears in a `pyproject.toml` spec, which always names the
    final version (e.g. `skcr-models>=0.39.2,<1`). It may appear only in `uv.lock`, as a temporary resolution until the
    final version is released and the lock is repinned (lock mechanics: `wilson-custom-stack-lambda-builds.md`).
  - `deploy --env other --stack-name X` == `deploy --env X`: any env not in `STANDARD_ENVS` is a custom
    stack (`pirlo/utils.py` `trigger_deploy_gitlab`). It sets `ENV=other` + `PAULUMI_CUSTOM_STACK_NAME`, and paulumi
    swaps the `other` stack name for the custom one (`paulumi.py` `_handle_other_stack`).
  - `destroy --env X` has no `--stack-name`; the env *is* the stack. `--force` also deletes data buckets.
    The destroy pipeline runs on the **current branch** (`Ref:` in `--dry-run`), with that branch's `remove_env`.
    Run it from a detached `origin/main` worktree so the fixed job runs (wilson 67495ab59, `.remove_env_template`).
    A wilson destroy takes 20+ min: the `wilson` app stack goes first, then `wilson_infrastructure` (its DB).
  - **List the real custom stacks** (2026-12-22): Pulumi state is in `s3://pulumi-backend-prod-07f0dd7/wilson/.pulumi/stacks/{wilson,wilson_infrastructure}/<stack>.json`
    (Common-Role profile). Compare with `pirlo status`: a GitLab env with no stack file is a leftover record
    (e.g. `mr-2981`). Delete it via the API: `POST environments/<id>/stop?force=true`, then `DELETE environments/<id>`
    (look up the id with `environments?name=<env>`). pirlo needs `GITLAB_TOKEN` (from `.claude/hub-env`) when no AWS login.
  - `deploy --force` overrides another pipeline's env lock.
  - **Defaults are dangerous**: `pirlo deploy` with no flags uses the cwd project, the current branch and `--env dev`.
    Never pass the flags through a shell variable set in an `&&` chain: if an earlier command fails, the variable stays
    empty and the deploy goes to dev (happened 2026-11-24, cancelled during the Pulumi refresh). Write the flags inline
    and check the dry run says `[<STACK>]` and `PAULUMI_CUSTOM_STACK_NAME`.
- **DB topology**: a custom wilson stack gets its own DB; custom football stacks use the dev DB.
- **Env rule**: every project deploys to its own `mr_<iid>` stack, wilson included. Wilson goes to `dev` only when the
  ticket needs a football pipeline run (football's `mr_<iid>` reads the dev DB). Before deploying to dev, check it with
  `pirlo status`. If it's occupied by an unmerged branch (the usual case), ask first; if it's empty or holds merged
  code, deploy.
- **`pirlo status` lists GitLab environments, not Pulumi stacks.** A row needs a GitLab environment with a last
  deployment (`_deployment_summary`). On 2026-12-15 wilson had no `dev` GitLab environment at all (deleted by
  wilson `remove_env` of the `julien` stack, pipeline 3190862718, 2026-12-13 00:03 UTC). Root cause in `remove_env` on
  wilson main: it looks up `environments?name=${ENV}`, but a `pirlo destroy` pipeline sets only `STACK_NAME` and
  `DELETE_ENV`, so `name=` is empty, GitLab returns every environment, and `jq '.[0].id'` stops and deletes the first
  one, ordered by id (lowest first). Between 2026-11-20 and 2026-12-13, every main destroy without `ENV` deleted
  an unrelated env: gaffer4, prod, gaffer2, gaffer1, gaffer3, amalia, staging, henri, alexis, dev, and on 2026-12-15
  `jimmy` (id 42731347, by the `mr-2981` destroy, pipeline 3202703140; the `mr-2981` record stayed) (records only; later
  deploys recreate them with new ids, losing history). Fix validated 2026-12-15: wilson !3052 (shared
  `.remove_env_template`). Any custom-stack destroy can delete an unrelated GitLab env; the Pulumi
  destroy itself uses `STACK_NAME` and is correct), so dev was missing from the table although the `wilson-dev` stack exists. Its
  state then only shows in the "CI/CD targeting environments" line (pipelines with `ENV=dev`). The next deploy job
  (`environment: $PULUMI_STACK`) recreates the environment.
- **francli** `football run|status --env`: an enum loaded from francli config. It includes `dev`, `staging`, `prod`
  and personal stacks (e.g. `andrei`). A brand-new stack name may be missing until francli config lists it.
  Success criterion used by the team: the main football pipeline SFN is all green for the finished match.
- **Missing files on dev** (a QA failure caused by the environment, not the change): `s3-copy <preset> --destination-env dev
  --matches <ids>`, from GitLab project `skillcorner/shared/migrate-and-copy`. It invokes the prod lambda
  `wilson-data_copy_tool-prod` (eu-central-1). Presets: match-infos, tracking-extrapolated, physical,
  physical-v301, dynamic-events, gi-*, copy-gt; or `no-preset --skcr-keys BUCKET:PATH`. It never copies to prod.
  `francli football tools migrate-and-copy` is a stub (`NotImplementedError`). For video, see
  `no-video-on-s3-on-dev.md`.
- **QA agents** (global, `~/.claude/agents/`): `qa-planner` turns a diff into `plan.yaml` (http / lambda / pipeline
  steps with oracles; matches from recent green dev runs). `qa/qa_run.py` (PEP 723 script, tests in
  `qa/test_qa_run.py`) executes it deterministically. Before running, it checks the pirlo env git tag (`refs/tags/<env>`,
  moved by the deploy pipeline's `update_tag` stage) equals the branch head. It polls
  `francli football status --format json` (`pipeline_status`, `processed_at`). `qa-verifier` judges the results and posts a short MR note.
- **Custom stack name gotchas** (2026-11-13, football !1734): pirlo rejects `mr_<iid>` (lowercase, digits, interior
  hyphens only) → the stack is `mr-<iid>`. francli then rejects `--env mr-<iid>` (its env enum is parsed from
  `football-<name>-<env>` lambda names with exactly one hyphen), and qa_run.py `pipeline` only runs the main SFN, so
  SFN scenarios on such a stack run manually via `aws stepfunctions start-execution` (`skip_list` takes full SFN names
  incl. the `-mr-<iid>` suffix). The mr stack's lambdas read the dev DB (`WILSON_DB_ENV=dev`), write the dev S3 buckets,
  never send to maldini, and its `football-domain-events-mr-<iid>` SNS topic has no subscribers (no async DB writes).
  A DB check can be forced on dev by invoking `wilson-apply_domain_events-dev` (eu-central-1) with an SQS-shaped
  domain event; restore with a later `occurred_at`. Run pirlo with `uvx --python 3.13` (3.14t fails building orjson).
  Use the installed `/home/andrei/.local/bin/pirlo` (GITLAB_TOKEN exported): `uvx pirlo` without UV_DEFAULT_INDEX pulls
  an unrelated public package. When re-forcing a dev DB check through `wilson-apply_domain_events-dev`, give each reset /
  restore event an `occurred_at` later than the last GI event of that match (monotonic gate), or it is held back.
