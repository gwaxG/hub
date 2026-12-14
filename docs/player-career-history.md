---
repo: [wilson, football-metadata-service]
mr: [wilson!3068, football-metadata-service!31]
verified_at: 2026-12-14
source: [https://app.notion.com/p/4306552a98c981c3b989eebc381f291b, https://app.notion.com/p/4306552a98c9816685c9d2958435fb43]
---

# Player career history (Heimspiel team_person)

Tickets [4699](https://app.notion.com/p/4306552a98c981c3b989eebc381f291b) (field + API) and
[4703](https://app.notion.com/p/4306552a98c9816685c9d2958435fb43) (refresh in the cron).
Both MRs by Tayeb Benterki, open on 2026-12-14, reviewer andrei.mitriakov.

## wilson!3068 (son 0.112.0)

- `Player.career_history` JSONField, migration `0295_player_career_history`, `db_default=[]`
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
- Needs son >= 0.112.0 bump before merge; the Hub sees it only after a
  `football-metadata-service-client` release + orion reading `detail.career_history`.

## Review points raised (2026-12-14)

- wilson MR has merge conflicts; check migration number.
- Cron moves `last_modified` for a staff-only field: one team rename/mapping touches every
  player who played there → client re-pulls. Ticket asks for it; confirm with PM.
- Retry duplicated in backfill, missing in cron → move into `_fetch_profiles` / dpc client.
- Team lookup dict is last-wins without `order_by` if a Heimspiel team id has several
  `TeamMatching` rows; check uniqueness.
- FMS loads all histories (~100k) into memory each run; ingestion pod is memory-tight.
