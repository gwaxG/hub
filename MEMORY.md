# Hub memory index

Index of the `docs/` file lake — one line per file, grouped by system.
Hand-maintained: whoever adds, renames, or removes a file in `docs/` updates
its line here in the same change. Line format: `- [title](docs/slug.md) — one-line hook`.

## hub

- [maldini-api OBR variant timeout](docs/maldini-api-obr-variant-timeout.md) — obr_type+phase = 2,552 aggregate cols, FINAL + count re-query blow the 45s CH limit
- [Archify MR review packs on wilson](docs/archify-mr-review-wilson.md) — detached MR worktree, HTTPS repo URL + base_revision for removed sources, scoped pinned code-analysis (unscoped server/ hangs)
- [hub-graph / hub-mr code graph tools](docs/hub-graph-code-graph-tool.md) — `hub-graph` (whole repo) + `hub-mr` (feature integration vs merge base) over one shared engine; artefacts in `hub/tmp`; the sys.path-root, topological-order and base-comparability traps
- [pirlo + francli dev loop](docs/pirlo-francli-dev-loop.md) — prerelease → pin → deploy (custom stack vs dev/staging) → francli pipeline green → destroy; custom-stack mechanics and DB topology
- [work-monitor desktop pane mod](docs/work-monitor-desktop-mod.md) — Claude desktop side pane: sessions via `ccd_session_mgmt` MCP, MRs + head pipelines via one GitLab GraphQL query, token parsed from ~/.bashrc; Notion link from the MR description (0.6.0); tokens rows named by session title (0.7.0); mod draw slots

- [argocd charts per project / maldini prod roll](docs/argocd-charts-per-project-maldini-roll.md) — argocd is a group of per-chart projects; maldini prod = manual `feat/update-<ver>` chart MR bumping both image tags
- [Infra team regular work](docs/infra-team-regular-work.md) — 6-month MR analysis of the 4 infra engineers: IAM tickets ~31%, Cognito, capacity tuning
- [GitLab MR stats per developer](docs/gitlab-mr-stats-per-developer.md) — one GraphQL query for group-wide merged MRs with diff stats + approvers; bot, self-approval, lock-file and cross-team comparison traps; HR xlsx form must be edited as XML
- [Notion All Tasks ticket runbook](docs/notion-tasks-ticket-runbook.md) — data source id, user id, Done-date automation overwrites backdating, Slack link rule
- [SkillCorner media storage map](docs/skillcorner-media-storage-map.md) — HEIMSPIEL images in FMS: task 4293 (!24/!10/!30, keys by our id) and task 4435 (!29, keys by HEIMSPIEL id, listing from the feeds, read through the matching, daily matching sync); traps (current season only, feeds need no credentials, 302 missing, pirlo full path, dev one-off Jobs, CI ruff/prek)

## kickoff

- [kickoff /metrics multi-worker bug](docs/kickoff-prometheus-multiworker-metrics.md) — uvicorn 4 workers = per-process counters → fake resets; fix = PROMETHEUS_MULTIPROC_DIR + MultiProcessCollector (kickoff!125), per-service hand MRs

## data-provider-clients

- [Heimspiel implementation overview](docs/heimspiel-implementation-overview.md) — Heimspiel as secondary metadata provider in wilson (no video): pipeline alongside SICS/SmrtStats (Apr 2026 snapshot)
- [Heimspiel match matchings script](docs/heimspiel-match-matchings.py) — list SkillCorner matches, resolve each one's Heimspiel MatchMatching via `get_match_matching`

- [Heimspiel extra time & penalty shootouts](docs/heimspiel-extra-time-and-penalties.md) — how the Heimspiel client models knockout matches past 90'; two data sources (result periods + events) needed together
- [Heimspiel placeholder teams](docs/heimspiel-placeholder-teams.md) — `show_team: "no"`; `Team.is_placeholder` in list + details paths; CE match creation skips them silently (dpc !44 → 1.14.0, wilson !2681)
- [Heimspiel match incident & coverage](docs/heimspiel-match-incident.md) — `match_incident` ids 3/4/6/7 → common `Match.incident`; `is_finished_with_coverage` = finished+full coverage (dpc !43)
- [N-to-1 competition mapping](docs/n-to-1-competition-mapping.md) — Notion 4149: only SICS is competition-based; Heimspiel NCAA has separate CEs for regular season and playoffs; `.get()` reverse lookups are the real break; designs dropped; wilson!2951 closed unmerged
- [Heimspiel split seasons & 1-to-N CE mapping](docs/heimspiel-split-seasons-ce-mapping.md) — comp 100 = Peru; which leagues split; wilson!2875: N CE matchings in creation + metadata crons, Gaffer, Forest launch/refresh; gaffer-front out of scope; metadata cron is ECS; Gaffer create-by-id sends every provider CE + SICS competition read (wilson!3083)
- [Heimspiel lineup & instruction ingestion](docs/heimspiel-lineup-ingestion.md) — task 807: TeamLineup (bench, sub-only players, rebuilt starters), subs+red cards only, minute−1+extra_minute timing (dpc !48 → 1.16.0, wilson !2540)
- [dpc private uv index](docs/dpc-uv-private-index.md) — named "internal" index; never UV_DEFAULT_INDEX (rewrites uv.lock); UV_PYTHON=3.13.4 for fresh venvs

## football

- [Football provider events fetch](docs/football-provider-events-fetch.md) — sics/smrtstats_events.json written per MatchMatching row, not the Gaffer creation provider; both matched → both files, run kwargs pick one; Heimspiel has none
- [Football custom stack data routing](docs/football-personal-stack-data-routing.md) — `mr-<iid>` / personal stacks: data buckets, DB, Wilson API on dev, Vidic prod; pipeline outputs, SNS topic per stack; kit colour writes need dev; gaffer envs: temp routing branch + FOOTBALL_TOPIC_ENVS to launch from Gaffer
- [Who launched a football run (start_sfn)](docs/football-start-sfn-who-launched.md) — requester in the start_sfn `Kwargs updated` log (dated stream prefix); missing when sizing crashes; match 231 negative player times break MatchInfos

## football-metadata-service

- [FMS architecture](docs/football-metadata-service-architecture.html) — football-metadata-service architecture page
- [Metadata migration wilson → FMS](docs/metadata-migration-wilson-to-football-metadata-service.html) — migration plan page
- [Multi-sport metadata service architecture](docs/metadata-service-architecture.md) — early proposal: match creation out of wilson into per-sport pipelines (Apr 2026)
- [Multi-sport metadata service final architecture](docs/metadata-service-final-architecture.md) — final proposal: central FastAPI metadata service for state + orchestration (Apr 2026)

- [kubectl guide](docs/football-metadata-service-kubectl.html) — operational kubectl commands for the football-metadata-service cluster
- [wilson data readiness probe](docs/wilson-data-readiness-probe.md) — hourly prod probe + 5 Grafana dashboards (!2782, !2820, !2822): per-check alert rules, noise tuning, GI via aggregated endpoints, physical censoring, async retry gotchas

## wilson
- [son release on merge](docs/son-release-on-merge.md) — wilson CI tags + publishes son when a merge to main bumps server/pyproject.toml; no pirlo release for finals; lambda repin stays manual
- [Competition matching 1-to-N](docs/competition-matching-mapping.md) — wilson !2860: N provider ids per competition, fan-out via get_provider_competition_ids, earliest() scalar readers; open: Forest .get(), gaffer-front, lambda repin to son 0.103.0
- [Provider CE matching rules and duplicates](docs/provider-ce-matching-rules-and-duplicates.md) — task 4110 vs main: how a provider match gets its CE, Heimspiel still filtered by competition matching, !2951 (N-to-1) contradicts "Heimspiel = CE only"

- [Configurable extra time half duration](docs/configurable-extra-time-half-duration.md) — NCAA 2x45+2x10 ET; CE run-param field (migration 0288, default 15, 10 for shorter halves), pipeline payload incl. partial reruns; merged 2026-11-17; prerelease-pin lessons
- [3-period matches: golden goal in period 3](docs/golden-goal-period-3-period-checks.md) — task 4372, done end to end: wilson!2968 (son 0.108.0), skcr-models!103 (0.46.0), football!1821/!1798/!1824; Slack decisions (`extra_time_half_duration` is theoretical, `home_team_side` length, relaunch list); `first_extra_time_period.end` null gap; dev matches 2101062, 2101037, 2070594; prod "Check number periods" crash on null `second_extra_time_period`, fix football!1851 (open, includes the physical v4 P4 clock fix from !1853)
- [Wilson Cognito JIT migration](docs/wilson-cognito-jit-migration.md) — verify-credentials + lookup-user (X-Migration-Key, prod-only key); exact username vs iexact login
- [Connect to physical ClickHouse](docs/physical-clickhouse-connection.md) — no public clickhouse.skillcorner.com; read host/user/password from /prod/wilson/CLICKHOUSE_CREDS (Common-Role profile), use public_host on 8443 HTTPS
- [Connect to maldini ClickHouse](docs/maldini-clickhouse-connection.md) — host/user from SSM /prod/clickhouse/{HOST,ADMIN_USER}, password from Secrets Manager; host clickhouse.skillcorner.com (endpoint not yet verified)
- [Physical v3/v4 flow: football → Icebergkamp → ClickHouse → wilson](docs/physical-v4-icebergkamp-flow.md) — S3→EventBridge→SQS→SFN→Glue→Iceberg→CH refresh; v3 statuses via 5-min sync task; v4 not served (CH reads dev snapshot); 2026-11-04 backfill backlog runbook; wilson domain-events filter allowlist (!2838) silently drops unlisted events — verify physical.loaded positively, not via empty DLQ; v4 DC columns + mapping in !2858; custom feed v4 columns via `physical.ready` in !2973 (events-file gap)
- [Physical check v3 bypass](docs/physical-check-v3-bypass.md) — `physical_check_v3_bypassed` serves graded players only (missing from check file stays censored) on ClickHouse `/api/physical/` and S3 `/match/{id}/physical/` (wilson!3056); custom route never; custom vs main from the view class
- [Match creation workflow](docs/match-creation-workflow.md) — provider match creation: Forest Admin activation → task-by-row scheduler → provider clients; MCS statuses, completeness re-runs, Heimspiel + video provider on one match
- [Heimspiel lineups in wilson](docs/heimspiel-lineups-wilson-flow.md) — !2540 merged (son 0.91.0): per-CE lineup source frozen by lineup_provider, ignored+reason statuses, operator lineups, inline HS subs, Vidic push + count-only gap, AddField relock trap
- [Video provider goals on Heimspiel lineups](docs/heimspiel-video-provider-goals-sync.md) — wilson !2846: SICS/SmrtStats goals replayed onto Heimspiel lineups (reset + replay, two triggers); gap task 4181 (Backlog): no sync on operator-edited or complete matches
- [SmrtStats kickoff time fallback](docs/smrtstats-match-creation-kickoff-fallback.md) — create_missing takes the hour from /advanced/videos (none before video); wilson!3064 (merged 2026-12-21) falls back on fixtures kickoff_time (dpc!60); prod: FailedToGetBasicMatchInfo 250/day → 0; open gap: lineups rejected by dpc until the video exists; check via `wilson-prod` log group; metadata cron is Heimspiel-only
- [Validating match creation on dev](docs/match-creation-dev-validation.md) — dev crons off → invoke with {"competitionedition_id"}, dev writes prod Vidic, make matches incomplete to re-run, capture Vidic payload without writing
- [Heimspiel vs SICS/SmrtStats in Forest Admin](docs/heimspiel-vs-all.md) — CompetitionEdition match-creation UI compared across providers
- [Backend serving Grafana dashboard + alert rules](docs/wilson-backend-serving-grafana-sync.md) — prod dashboard via grafana-dashboards !132 (open), dev draft deleted !122, wilson copies removed wilson !2967; 401/403 + health rules via SNS, check through the API
- [Player career history](docs/player-career-history.md) — 4985: furthest future end served as null (wilson!3102, FMS!33); tasks 4699/4703: staff-only career from Heimspiel team_person as `PlayerCareerHistory` rows, Athletes-only, merge per Heimspiel team (Unknown clubs apart); wilson !3068 + !3100 (son 0.117.1), FMS !31 mirror (daily 10:00 Paris), client !16; full backfill before the Tuesday cron, rollback trap, son version race, local QA on a custom stack, open no-role-spell question; prod backfill result, no unparsable stint dates in prod, dpc!62 warning
- [Wilson player metadata cron](docs/wilson-player-metadata-cron.md) — Heimspiel player sync + per-field `metadata_source` locks live in wilson; weekly ECS cron Tuesdays 09:00 UTC (!2832, merged), warnings only; FMS ingestion is create-only; /person retried on 429/5xx by dpc, spent retries raise `tenacity.RetryError` (unwrapped in wilson!3104)
- [NCAA Heimspiel lineup fixes (Dec 2026)](docs/ncaa-heimspiel-lineup-fixes.md) — tasks 4772/4748/4773/4774/4847 → MRs; re-entries keep first entry, Gaffer `TBD` = contract-only SUB at 00:00, Ops workflow on a gaffer env, 4773 scope; 4847 premise not reproduced (positions-only Gaffer save keeps lineup_provider)
- [NCAA lineups vs Heimspiel](docs/ncaa-lineups-vs-heimspiel.md) — read-only `evaluate_ncaa_lineups` command (unmerged branch); mapping, minute and position conventions
- [Customer object permissions](docs/wilson-customer-object-permissions.md) — guardian `{level}_permission_{package}` grants; The Bench group save wipes hand-made referee grants; Forest CE action schema lacks referee codenames; 60 s cache
- [Match uniqueness window](docs/match-uniqueness-window.md) — duplicate guard for Gaffer/Forest/merge_teams: ±24h home/away pair (was 12h), wilson !2695
- [Prod DB overload 2026-10-15](docs/prod-db-overload-octopol-2026-10-15.md) — gaffer 504s: octopol 6-account deep-offset/huge-filter API scraping OOM-restarted skcr-prod-aurora; how to investigate (PI, Logs Insights, Sentry API); fix wilson !2722
- [Match rerun after sensitive data change](docs/match-rerun-on-data-change.md) — wilson !2981 (open): `rerun_flagged_at` stamp on all but not_available matches, `RerunSchedule` + `MatchRerun` (classic + custom feed runs), 15-min sweep lambda relaunches postmatch after 2 h, failed run → to_rerun + Sentry; traps: TO_RERUN flag blocks the sweep, lambda son lock recipe, migration renumber vs dev DB, lineup change detection on the sheet view
- [Gaffer BFF routes + imprecise timing on read](docs/gaffer-bff-routes-and-imprecise-timing.md) — new wilson Gaffer route needs 3 proxy files; GafferBusinessError registry + reasons rows; pull report has no event count; timing_precision/match_time storage, period_end stored at cap−1 min, dpc 45/45/15/15; wilson!3091 + gaffer!199 closed unmerged 2026-12-22; pull redone in wilson!3105 + gaffer!201 (drafts, QA passed; unmatched HS player = 500; mr-stack QA traps; backend review: smaller son diff, SICS position regression, scratch-copy test recipe); `approximateTiming` read field in wilson!3103 (any-video timestamp → null)
- [End-to-end Gaffer test env](docs/gaffer-e2e-test-env-front-backend-wilson.md) — front MR `backend::mr-<iid>` → gaffer env MR (`preview` + `wilson::<env>`) → Wilson env; only gaffer* envs use the gaffer Vidic (mr-<n> writes prod Vidic); KEDA scale-to-zero; pirlo deploy to gaffer4; seed + Vidic push from a local shell; headless Playwright UI QA with a saved login; saves rewrite instruction ids
- [Gaffer lineup swap rerun](docs/gaffer-lineup-swap-rerun.md) — match-form player swap re-creates the TPM; !2829 closed 2026-11-26, moved to wilson !2981 (task 4412): rerun_flagged_at schedule replaces the TO_RERUN flag + warning, DE checks reset kept; Forest same gap; Metabase 6660 daily detection
- [GI v3 skip path publishes stale GI](docs/gi-v3-core-events-skipped-stale-gi.md) — sync Failure → Core Events Skipped → DE Aggregate on old CSVs, DE checks untouched; Gaffer swap → WyscoutPlayerIdException; fix: DE checks reset on full launch, open in wilson !2981 (was !2829)
- [GI check race in dynamic_events_agg](docs/gi-check-race-dynamic-events-agg.md) — GI QC only publishes an SNS event since f451572bb; aggregates read the check from the DB before wilson applies it → gi_check_passed=False; fix football !1734 + skcr-utils !207 (handler method) QA-validated but CLOSED UNMERGED 2026-12-14, race still open; 151-match prod backfill list (task 4226)

- [son schema changes vs football lambdas](docs/son-schema-changes-break-football-lambdas.md) — dropping a son column breaks football + wilson lambdas on older son (they SELECT every declared column); adding a NOT NULL column breaks their INSERTs; who loads Player, pirlo prerelease relock flow, rollout order
- [Football launch cron + processing pool](docs/football-launch-cron-processing-pool.md) — `_by_cron` = 1-match/min task_by_row over MatchBeating active flag; who sets it; future-match guard (wilson !2664, football !1575); ADR 0011 MatchBeating writes via launch_attempted event (wilson !2818) + son-pin-before-lambda rule
- [Decommissioning a wilson lambda](docs/wilson-decommission-lambda.md) — lambdas created from their folder, so delete folder + CI build job + ECR by hand; prepare_preprod_for_match removed (wilson !2845); `_done` flag means "match fully created", keep it
- [Wilson custom-stack lambda builds](docs/wilson-custom-stack-lambda-builds.md) — lambda_config environments (stack name + `other`) → regenerate lambda-builds.yml; prerelease via uv.lock only; hyphenated stack names
- [Launch checks and the period_starts removal](docs/wilson-launch-checks-period-starts-removal.md) — wilson!3084: run_checks runs in Wilson before the lambda; timeline checks only with vidic_video_id (Forest classic defers to pipeline); re-timing, video_filepath checks and matches/{id}/launch removed; BFF relay left; son 0.113.0 race
- [Match S3 folder rename via SQS](docs/match-s3-folder-rename-outbox.md) — unique_name change → FIFO queue → edit_match_name_s3 lambda (retries + DLQ); publish after commit (wilson !2908); team short-name rename on the same queue (!2965, open): stale-instance revert on double submit
- [Find client IP by username](docs/find-client-ip-by-username.md) — no log has user+IP; join CloudWatch `request_log` (user) with CloudFront logs in `skcr-files-prod/cf-logs/` (IP, ~1 week) on time+path+params; WAL calls only show the WAL server IP (34.34.246.x)
- [J-League videos move to skcr-jleague](docs/jleague-video-bucket-migration.md) — wilson!3088: `from-platform/` + `from-platform-u21/`, `match_name` tag contract, ECS role grant for Gaffer imports, Forest lists no U21, Forest `jleague_video` reads stale v1 status.json
- [No video on S3 on dev](docs/no-video-on-s3-on-dev.md) — dev pipeline check falls back to legacy skcr-algo-dev mp4 when the vidic-v2 Video row wasn't copied

## kickoff services

- [match-lifecycle journal from Toni events](docs/match-lifecycle-toni-pipeline-journal.md) — match-lifecycle!3: EventBridge rule on Toni's prod bus → SQS → `match_journal_entry`; occurred_at == stopped_at on successes; dedup on (match, step, ended_at); one-queue-policy trap

- [Kickoff service bootstrap MRs](docs/kickoff-service-bootstrap-mrs.md) — the 6 infra MRs of a new kickoff service, review by diffing a sibling; template IAM gaps (sns:Unsubscribe, Aurora alarm ARN) found on match-lifecycle iamskcr!1461

## monitoring

- [Grafana dashboards via Git Sync](docs/grafana-git-sync-dashboards.md) — Main org `git-sync-org-1` folder = GitLab grafana-dashboards repo; save in UI → MR, no approval; alerts and Sandbox stay out of git-sync folders

## cicd-catalogs
- [cicd-release accumulated release ("MergeBot")](docs/cicd-release-accumulated-release.md) — `prepare-release-mr` job keeps a standing `chore(release): vX.Y.Z` MR; feature MRs do not bump (skcr-models); a human merges the release MR; new optional event fields reach every consumer
- [cicd-release lint-mr-title runner tags](docs/cicd-release-lint-mr-title-runner-tags.md) — untagged job queued ~17 min on SaaS runners; `lint_tags` input (MR !95)
