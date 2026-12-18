---
repo: [wilson, data-provider-clients]
mr: [wilson!3064, data-provider-clients!60]
verified_at: 2026-12-18
---

# SmrtStats match creation: kickoff time fallback

Ticket [4774](https://app.notion.com/p/4326552a98c9810a876afd07c6e73ff6).

## How the date is set today

- `MatchProviderManager.create_missing` (`server/son/models/match_provider_manager.py`) gets the
  provider match from the SmrtStats fixtures (`get_matches`). The fixtures `date` is day-only (UTC day).
- For SmrtStats only, it then calls `get_basic_match_info` (`/advanced/videos`) for the exact hour.
  Before the video exists, this endpoint has no metadata → `ValidationError` →
  `FailedToGetBasicMatchInfoException` (294 matches blocked in Dec 2026). These errors close through the
  `PROVIDER_MATCH_CREATED` resolution (`son/operation_error_resolution.py`).
- Score null on an `Ended` fixture is already blocked earlier by `UnplayedMatchCreationException`.

## MR design (open, Draft)

- dpc!60 adds `kickoff_time: time | None` (naive UTC) to the SmrtStats and common `Match` models.
- wilson!3064: on `HTTPStatusError`/`ValidationError` from `/advanced/videos`, use fixtures day +
  `kickoff_time`. No `kickoff_time` → raise as before.

## Trap found in review (2026-12-17)

- The metadata update cron (`get_matches_for_metadata_update` / `update_created_match_metadata` in
  `son/clients/provider/match_utils.py`) only covers Heimspiel-matched competition editions. Nothing
  refreshes the `date_time` of a SmrtStats match later. A fallback hour is final unless re-synced on
  purpose (~5% differ from the `/advanced/videos` hour, ~1% a different day).
- The shared except also catches transient HTTP errors, so a 5xx creates the match with the fallback hour.
- The MR set son 0.112.0 while main was at 0.115.1.

## Takeover result (2026-12-18)

- Fixes pushed on wilson!3064 (merge of main, son 0.116.0): fallback only on a missing video, `reason` on
  `FailedToGetBasicMatchInfoException`, date re-sync in `create()` for incomplete matches whose
  `datetime_source` is `smrtstats`, date only (`match_day` and scores set to None in the copy, because the
  SmrtStats client hardcodes `matchday=1` and would move Heimspiel-created matches to "Round 1").
- `/advanced/videos` with no video answers **HTTP 200** with `{"message": "No videos found for match <id>",
  "match_positions": ...}` → pydantic `ValidationError` (seen live on 8 matches), not a 404.
- QA on `mr-3064`: SmrtStats season 5410 = CE 1581. Use the single-match lambda
  `wilson-create_match_from_provider-mr-3064` with `{provider, provider_match_id, provider_competition_edition_ids}`:
  the CE lambda creates every missing match of the CE. Custom stacks use prod Vidic (`VIDIC_ENV=prod`), so a
  creation calls `create_video` on prod; the live fallback creation was skipped for that reason.
- To make a match re-run the MATCHED-incomplete path without Vidic pushes: `.update(stadium_id=None)` on the stack
  DB (`.update()` keeps `datetime_source`; an API/Gaffer edit flips it to `skillcorner`).
- The QA runner gets 401 on `/api/match/<id>/` (needs auth): check results in the stack DB.
