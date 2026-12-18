---
repo: [football, wilson, paulumi, pirlo]
mr: []
verified_at: 2026-12-18
source:
  - https://skillcorner.slack.com/archives/C0C0G2KR1GF/p1797341911830619
---
# Football custom stack: where each resource resolves

Verified against the football mirror (`workspace/skillcorner/applications/football/pulumi`; kit path on origin/feat/jersey-colors). A custom stack `mr-<iid>` (or a personal stack) is a full football deployment, but its data goes to dev or to its own copy.

## How the stack name reaches football
- `pirlo deploy --env other --stack-name mr-<iid>` sets `ENV=other` and `PAULUMI_CUSTOM_STACK_NAME`. paulumi swaps the stack name (`devops/paulumi/src/paulumi/paulumi.py` `_handle_other_stack`).
- So `pulumi.get_stack()` is `mr-<iid>`, and football uses it as `ENV` (`01_infra/football_infrastructure.py:124`).
- paulumi `get_env_name` folds any non-standard football stack to `dev` (`devops/paulumi/src/paulumi/helpers/utils.py:217-224`). Football uses that fold to decide "personal".

## Resource routing
| Resource | Custom stack `mr-<iid>` | Where in code |
|---|---|---|
| Data buckets `skcr-data`, `skcr-algo`, `skcr-football-data-raw-us`, `skcr-tmp-standard-us` | `-dev` suffix (dev buckets) | `skillcorner-common/pulumi/football.py:40-55`, default branch |
| Pipeline output bucket `skcr-football-pipeline-output-<stack>` | Own bucket, one per stack | `football_infrastructure.py:62-69, 249-254`; `02_compute/football.py:236-244` |
| Wilson DB | Dev DB, read-only (`WILSON_DB_ENV=dev`, `WILSON_DB_READONLY=1`) | `02_compute/football.py:257-268` |
| Wilson DB on the dev stack itself | `SKILLCORNER_ENV=dev`, so pires reads `/dev/wilson/DB_CREDS` (dev Aurora `skcr-dev-aurora-cluster.cluster-cwp2oac5q7tz.eu-central-1.rds.amazonaws.com`, confirmed by a local `SKILLCORNER_ENV=dev` shell_plus); `WILSON_DB_READONLY=1` on every stack | son `settings.py` on wilson main: `_db_creds_schema_extra`, `_apply_read_only` adds `-c default_transaction_read_only=on` (a guard, not a privilege boundary; only in lambdas whose son pin has it) |
| SSM and Secrets Manager | `/mr-<iid>/...` prefix, settings copied from `/dev/` at deploy | `02_compute/football.py`, `01_infra/personal_stack_settings.py` |
| Vidic | **Prod** API: `VIDIC_BASE_URL` `https://vidic-api-envoy.skillcorner.com` and `VIDIC_CLUSTER_BASE_URL` `vidic-api.vidic2` are hard-coded; the decode SFN is `vidic2_decode_video-prod`. IAM `vidic_env` is `prod` only on ENV `prod` | `02_compute/football.py`, `aws/main/video_processing/step_function_config.yaml`, `01_infra/role_policies.py:17, 351` |
| Wilson API client | Dev API, dev credentials (`FOOTBALL_SKILLCORNER_ENV`) | `02_compute/football.py:249`; `events_and_possession_v4/auto_events_v4/app.py:109` |
| Domain-events SNS topic `football-domain-events-<stack>` | Own topic, no subscriber in the stack | `01_infra/sns_config.py:33-36` |
| Maldini ingestion queue | Not used: `SKILLCORNER_ENV` not in prod/dev, so aggregates emit a domain event | `dynamic_events_agg/aggregate_pa/app.py:113-127` |

## Consequence: kit colour writes need dev
- `standalone/update_team_kit` (jersey-colors branch) does not write the DB. It publishes `MatchHomeTeamKitCorrected` / `MatchAwayTeamKitCorrected` (`update_team_kit/app.py:53-59`). Wilson's consumer links the kit.
- The event goes to the stack's own SNS topic. On `mr-<iid>` nothing subscribes, so the kit change never reaches the DB.
- So jersey-colour tests on a personal stack cannot reach the DB. Deploying to dev works because dev's topic has Wilson's subscription.
- Not verified: the exact Wilson consumer subscription, and whether destroy cleans up the pipeline-output bucket (buckets are retained across destroy, see `_retain_and_adopt_s3_buckets`).

## Gaffer envs (gaffer2/3/4): run football end to end from Gaffer
Done on gaffer3 by Marthe (Dec 2026): full matches launched from Gaffer gaffer3, SUCCEEDED.
- By default a football stack on a gaffer env reads the **dev** Wilson DB and **prod** Vidic. A launch from Gaffer then cannot see the gaffer match.
- Fix: deploy a temporary football branch = main + routing commit `c05ebd8e7` ("route the gaffer stacks to their own Wilson and Vidic gaffer", on `tmp/gaffer2-vidic-gaffer`; never merge). For `env.startswith('gaffer')` it sets:
  - Wilson DB: no `WILSON_DB_ENV=dev`, so `/<env>/wilson/DB_CREDS`;
  - Vidic: `vidic-api-gaffer-envoy` (lambdas) and `vidic-api-gaffer.vidic2` (EKS jobs);
  - video decoding: `vidic2_decode_video-gaffer`.
- The branch's top commit adds `pulumi/01_infra/Pulumi.gaffer2.yaml` (`personal_wilson: "true"`), so it is gaffer2-specific. The routing commit itself is generic: cherry-picked alone onto main, it worked on gaffer4 (2026-12-16, match 2100375 SUCCEEDED from Gaffer gaffer4).
- Deploy: `uvx pirlo deploy --project-name football --branch <branch> --env gaffer3`.
- Still on dev: the data buckets and the OperationError log. Runs show in `football_main-<env>` (not `football_main-dev`). Files land in `skcr-football-data-raw-us-dev` and `skcr-data-dev` under the match id, so a gaffer match id that also exists on dev **overwrites the dev match's files** (2100375, 2026-12-16). Only `skcr-football-pipeline-output-<env>` is per stack.
- Teardown: `pirlo destroy --project-name skillcorner/applications/football --env gaffer4`, **never `--force`** (it targets the env's data buckets, which for a gaffer env are the dev ones). Football's `teardown_env` (cicd-catalogs `.remove_env_template`) matches the GitLab env by exact name, so it does not have wilson's old wrong-env deletion bug. Then redeploy wilson `main` on the gaffer env: it drops the Heimspiel creation lambda and the `FOOTBALL_TOPIC_ENVS` entry (orphan SNS subscriptions to the deleted topic remain, harmless).
- Statuses and playing time reach Wilson gaffer only through domain-events SNS subscriptions. Wilson creates them only for `FOOTBALL_TOPIC_ENVS = {dev, staging, prod, tactical, decoupl}` (`wilson/pulumi/01_infrastructure/domain_events_queue.py:60`): add the gaffer env on a temporary Wilson branch too.
- Wilson gaffer envs also miss the Heimspiel creation lambdas and crons: see [ncaa-heimspiel-lineup-fixes.md](ncaa-heimspiel-lineup-fixes.md).

## Gotchas
- Dev is shared. A deploy to dev replaces dev's stack state for everyone. Check `pirlo status` first.
- Older notes say a custom stack writes the dev S3 buckets. That holds for the data buckets only; pipeline outputs are per stack.

Related: [pirlo-francli-dev-loop.md](pirlo-francli-dev-loop.md), [football-launch-cron-processing-pool.md](football-launch-cron-processing-pool.md).
