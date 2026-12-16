---
repo: [wilson, football-metadata-service]
mr: [wilson!3068, football-metadata-service!31]
verified_at: 2026-12-16
source: [https://app.notion.com/p/4306552a98c981c3b989eebc381f291b, https://app.notion.com/p/4306552a98c9816685c9d2958435fb43]
---

# Player career history (Heimspiel team_person)

Tickets [4699](https://app.notion.com/p/4306552a98c981c3b989eebc381f291b) (field + API) and
[4703](https://app.notion.com/p/4306552a98c9816685c9d2958435fb43) (refresh in the cron).
Both MRs by Tayeb Benterki, open on 2026-12-14, reviewer andrei.mitriakov.

## wilson!3068 (son 0.114.0)

- `Player.career_history` JSONField, migration `0296_player_career_history` (renumbered: main took 0295), `db_default=[]`
  so lambdas on older son still insert.
- `son/clients/provider/player_career_history.py`: `heimspiel_team_lookup()` loads all
  Heimspiel `TeamMatching` once per run (keyed by `provider_team_id` str);
  `build_career_history(PersonProfile.career, teams)` → `{team: {id, name, gender}, start, end}`,
  unmapped / no team → `{id: null, name: "Unknown", gender: null}`, Heimspiel order, no dedupe.
- API: last field of `/players/` + `/players/{id}/`, staff-only via `STAFF_ONLY_FIELDS`.
- Cron: `_update_career_history` inside `update_player_attributes`; rebuilt every run, written
  (and `updated_at` moved, history row written) only on diff; failed `/person` keeps the list.
- `backfill_player_career_history` command: writes with `updated_at=F('updated_at')` (no
  last_modified move), own retry on 429/5xx/timeout. Run before the next Tuesday cron.
- Known gaps (follow-up tickets): unparsable dates not logged with raw value (dpc drops it);
  cron has no backoff on 429/5xx.

## football-metadata-service!31 (draft)

- `player.career_history` JSONB (alembic `005`), the one in-place updated field of the mirror
  (ADR 0012). Each ingestion run: `read_career_histories()` (wilson non-empty lists) vs local,
  diff written in one executemany; dropped in wilson → emptied (only for ids this run saw).
- Served on `PlayerDetail` only, to any authenticated caller (no staff notion in FMS).
- Needs son >= 0.114.0 bump before merge; the Hub sees it only after a
  `football-metadata-service-client` release + orion reading `detail.career_history`.

## Review points raised (2026-12-14)

- wilson MR has merge conflicts; check migration number.
- Cron moves `last_modified` for a staff-only field: one team rename/mapping touches every
  player who played there → client re-pulls. Ticket asks for it; confirm with PM.
- Retry duplicated in backfill, missing in cron → move into `_fetch_profiles` / dpc client.
- Team lookup dict is last-wins without `order_by` if a Heimspiel team id has several
  `TeamMatching` rows; check uniqueness.
- FMS loads all histories (~100k) into memory each run; ingestion pod is memory-tight.

## Takeover 2026-12-15/16 (state: ~/.cache/skillcorner-dev/player-career-history-4699)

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
- Domain points for the PO: coach stints are not filtered (no role filter); loans overlap the parent club
  unlabelled; team gender comes from `Team.gender`, often blank → `gender: null` on mapped teams.
  `TeamMatching`/`PlayerMatching` are unique both ways, so the last-wins lookup concern is moot.
- Follow-ups kept by the user: cron retry/backoff (Notion 4336552a98c9819c94b3c639b186bc6f), unparsable
  date logging in dpc (Notion 4336552a98c981e184e4d6a65f982254).
- FMS!31: released separately after wilson. Branch carries a QA prerelease lock pin (`fda22d4`, son
  0.113.0a0) to replace with the final `son>=0.114.0` lock. FMS cannot deploy to custom stacks
  (CI `validate-env` allows dev/prod only, GitOps from main).
