---
repo: [wilson, football-metadata-service, football-metadata-service-client]
mr: [wilson!3068, wilson!3100, football-metadata-service!31, football-metadata-service-client!16, data-provider-clients!62]
verified_at: 2026-12-22
source: [https://app.notion.com/p/4306552a98c981c3b989eebc381f291b, https://app.notion.com/p/4306552a98c9816685c9d2958435fb43, https://skillcorner.slack.com/archives/C09QC1QHQTX/p1797850293604169]
---

# Player career history (Heimspiel team_person)

Tickets [4699](https://app.notion.com/p/4306552a98c981c3b989eebc381f291b) (field + API) and
[4703](https://app.notion.com/p/4306552a98c9816685c9d2958435fb43) (refresh in the cron).
Started by Tayeb Benterki, taken over by andrei.mitriakov. State on 2026-12-22: wilson!3068,
wilson!3100, FMS!31 and client!16 merged on 2026-12-21; client release MR !18 (v0.6.0) open;
prod backfill run by hand after the 3100 deploy.

## Rules (ticket, "Update following QA" tab overrides "Initial specs")

- Source: Heimspiel `/person` `team_person`; `team.id`, `role.group`, `start`, `end` are read.
  Only `role_group == "Athletes"` spells are kept (PM decision on Slack after Lucien's review,
  wilson!3100). Scan of 3,200 matched players on mr-3068: 1 real `Coaches` spell (player 16688),
  3 players with spells that have **no** role group, apparently youth/reserve teams (987721,
  987678, 1065162), which the strict filter drops. Question to the PM whether to keep no-role
  spells (drop only Coaches/Management/Referees) was open on 2026-12-21. Any rule change needs
  a full backfill again (or waits for the Tuesday cron, which rebuilds every player).
- Entry: `{team: {id, name}, start, end}`; unmapped team → `{id: null, name: "Unknown"}`.
  No `gender` (removed after QA).
- Sort by start then end; merge consecutive stints of the same **Heimspiel** team (wilson!3100:
  different unmapped clubs stay separate Unknown rows; a stint with no team never merges; a team
  has one Heimspiel matching, so mapped teams behave as before) when both dates are set and `next.start <= prev.end + 1 calendar month`; overlaps merge;
  merged end = latest, or null if one is null. Player 698102: 5 stints → 3 entries.

## wilson!3068 (son 0.116.0)

- Table `PlayerCareerHistory` (migration `0296_playercareerhistory`), not a JSONField: nothing
  changes on `api_player`, so lambdas on older son are unaffected for reads and inserts.
  The FKs have no `ON DELETE` in the DB (Django cascades in Python): rolling the image back
  after the backfill breaks player/team delete and merge → migrate `api` back to `0295` or
  empty the table first.
- `son/clients/provider/player_career_history.py`: `build_career_history` (sort + merge),
  `replace_career_history` (delete + bulk_create, one block), `career_history_as_json` (ISO
  dates for the `PlayerMetadataUpdateHistory.updated_fields` JSONField).
- API: last field of `/players/` and `/players/{id}/`, staff-only.
- Cron (`update_players_metadata`, Tuesdays 09:00 UTC) rebuilds it; writes and records a
  `PLAYER_INFO_UPDATED` history row only on a diff.
- `backfill_player_career_history`: stints are their own rows, so `last_modified` never moves
  (customers sync on `last_modified__gte`). Each player in its own transaction after the
  cron's `_ensure_identity_unchanged` (matching row FOR UPDATE): a merged/deleted player ends
  as `skipped`, only a team deleted meanwhile fails at commit (`failed`); the run goes on.
  Prints `checkpoint: resume with --after-matching-id <id>` every 500 players; `--missing-only`
  retries players with no stints. Measured on custom stack mr-3068: about 1–3 min per 1000
  players, so roughly 5 h for ~102k in prod: start it before the Tuesday cron.

## wilson!3100 (son 0.117.1)

- Athletes-only filter + merge on the Heimspiel team id, in `build_career_history`. Ethan
  Mbappé ticket example: 9 stints → 8 rows (was 4). Verified with a throwaway command on
  mr-3068: 387 of the first ~1,000 stored players had merged Unknown rows that now split.
- Backfill must run **without** `--missing-only` after a rule change, or players that already
  have stints are skipped. Two backfills at once can hit the unique `order` (→ `failed`).

## football-metadata-service!31

- Mirrors the rows in its own `player_career_history` table (ADR 0012); team name refreshed
  from wilson. Pinned `son>=0.116.0` (0.114.0 was never released: wilson skipped to 0.115.x).
  The clearing scope (`mirrored`) is read before the wilson read, so an overlapping run never
  empties a player it just created. No filter logic: wilson's rows are copied as they are.
- Prod ingestion CronJob `ingest-metadata`, daily 10:00 Europe/Paris (chart repo
  `devops/argocd/platform-services/football-metadata-service`, `environments/prod/values.yaml`),
  namespace `football-metadata-service-prod`. Its log prints `Career histories: N from wilson |
  M updated`. No chart change was needed for this feature.

## football-metadata-service-client!16

- `PlayerDetail.career_history` (`CareerHistoryEntryPublic`, `CareerHistoryTeamPublic`).
  Repo uses the accumulated release flow ([cicd-release accumulated release](cicd-release-accumulated-release.md)):
  no version bump in the MR; the release bot's MR !18 cuts 0.6.0.

## Hide the contract end (task 4985, wilson!3102 + FMS!33, open 2026-12-22)

[Ticket 4985](https://app.notion.com/p/43e6552a98c9813f82e0c509e6723ee8): the furthest `end` is in practice the
Heimspiel contract end, not to be exposed yet. Read-time rule, DB untouched: max of the **non-null** ends (null
ends ignored, user decision); if `>= today` (UTC) every entry tied at that end is served with `end: null`.
Not "last entry": `order` sorts by start, so e.g. a first-team stint can end after the reserve-team one.

- wilson: `hide_contract_end` in `son/serializers/player_career_history_serializer.py`, applied by a
  `list_serializer_class` (reuses the staff prefetch, no extra query). Works on DRF ISO date strings, so a
  `REST_FRAMEWORK['DATE_FORMAT']` override would break it silently. son 0.117.2.
- FMS: a wilson serializer change never reaches FMS — it mirrors raw rows through the son ORM — so FMS has its
  own copy of the rule in `app/schemas/player.py`, called once in `_to_detail` (detail only; the list has no
  career_history). Its API path imports no son, so a shared son function was rejected (Django in FMS + two releases).
- Output changes when a stint end crosses today without any `updated_at` move.

## Rollout order

wilson!3068 + wilson!3100 merge → prod deploy (migration 0296, son 0.117.1) → backfill (full,
~5 h, before the Tuesday cron) → FMS picks the rows at its next daily run → client release
MR !18 → consumers. FMS!31 and the client do not depend on wilson!3100 and could merge in any
order.

## Lessons from the takeover (2026-12-15/16, state: ~/.cache/skillcorner-dev/player-career-history-4699)

- **son version race:** main released 0.112.0 then 0.113.0 while the MR sat open, each time with
  the same bump as the branch. A clean merge hides it (identical line), but the merge then tags no
  new son. Before merging a son MR, check `git ls-remote --tags origin v<version>`; re-bump if taken.
  Same race renumbered the migration (main added its own 0295).
- **QA on a custom stack, run locally:** `SKILLCORNER_ENV=mr-3068 DJANGO_SETTINGS_MODULE=wilson.settings_local
  uv run --project . server/manage.py ...` reaches the stack's own Aurora (`/mr-3068/wilson/DB_CREDS`,
  publicly accessible). Common-Role has no `ecs:RunTask`, so local runs replace the ECS tasks.
  settings warn "invalid SKILLCORNER_ENV, fallback to dev" for env-keyed secrets; the DB is unaffected.
  The custom stack gets the `update_players_metadata` task only if its name is in
  `pulumi/aws/management/update_players_metadata/ecs_task_config.yaml` environments (temp commit, revert before merge).
  `pirlo destroy --project-name wilson --env mr-3068` (no `--stack-name`); deploy is `--env other --stack-name mr-3068`.
- **QA result (1000 players):** backfill filled 1000/1000, `updated_at` untouched; cron rebuilt exactly the
  84 seeded histories (Unknown→mapped, transfer, end date, team rename) and moved `updated_at` only for them;
  staff-only on detail and list. ~43% of stints are `Unknown` (youth teams mostly unmapped).
- Domain point for the PO: loans overlap the parent club, unlabelled.
  `TeamMatching`/`PlayerMatching` are unique both ways, so the last-wins lookup concern is moot.
- Follow-ups kept by the user: cron retry/backoff ([Notion](https://app.notion.com/p/4336552a98c9819c94b3c639b186bc6f)), unparsable
  date logging in dpc ([Notion](https://app.notion.com/p/4336552a98c981e184e4d6a65f982254)).

## Prod backfill result and unparsable dates (2026-12-22, task 4782)

- Full prod backfill (2026-12-21/22, ~9.5 h at ~3 players/s): 101,188 of 101,670 players got a history,
  475 `no_data`, 7 `unreachable` (Heimspiel 502 / connection reset, plus Heimspiel 107574 where `/person`
  returns `null` → `DetailedPerson` "Input should be a valid dictionary" — dpc doesn't guard a null person).
- Read-only prod scan: of ~625k `PlayerCareerHistory` rows, 18 have `start` null (15 players), and the
  same players have the null `end`s. Their raw `/person` `team_person` values are all JSON `null` (really
  missing): **no unparsable Heimspiel stint date exists in prod today**, so QA of the warning needs a
  synthetic payload.
- data-provider-clients!62 (1.18.1, [4782](https://app.notion.com/p/4336552a98c981e184e4d6a65f982254)):
  `DetailedPerson` `model_validator(mode='before')` logs
  `Heimspiel person <id>, team_person <id>: unparsable <start|end> date <raw>` (stdlib logger
  `data_provider_clients.football.models.heimspiel.person_profile`); `parse_heimspiel_date` stays silent
  (it also serves season/match dates). Wilson routes it: `LOGGING` root `''` logger at INFO →
  `console_json` **only after wilson!3101**: dpc is imported while settings load, before Django's
  `dictConfig`, so `disable_existing_loggers: True` disabled every dpc logger (QA on mr-3101 showed no
  warning). wilson!3101 names `data_provider_clients` in `settings_base.LOGGING`. Other libs imported that
  early (skcr_utils, vidic_client…) are muted the same way unless named.
- QA trick when Common-Role lacks `ecs:RunTask`/`events:DisableRule`: a temp commit enables the ECS task's
  EventBridge rule on the custom stack (`wilson.py` gates rules on `ENABLE_EVENT_BRIDGE` = prod/teamapp)
  with `rate(15 minutes)` and a QA command; revert + redeploy removes the rule, the log group stays.
- Wilson pins dpc twice: root `pyproject.toml` exact `==` pin and `server/pyproject.toml` range; a dpc
  prerelease goes into the root exact pin temporarily (precedent 61e7a74ad), final version before merge.

