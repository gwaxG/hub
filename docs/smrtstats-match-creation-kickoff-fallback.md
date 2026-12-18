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

## Rule moved to data-provider-clients (2026-12-18)

- The "no video yet" rule (404, or the 200 "No videos found" body) and the fixtures fallback live in dpc!60:
  `SmrtStatsApiClient.get_basic_match_info_if_video(match_id) -> MatchInfo | None` and
  `get_match_reference_datetime(match) -> datetime | None` (aware UTC). Any other HTTP error is raised.
- wilson: `SmrtStatsMatchDate` in `server/son/match_creation/smrtstats.py` (with `FailedToGetBasicMatchInfoException` and its reason) holds all the SmrtStats client calls; `match_provider_manager` only calls `reference_match` and `resync`. It maps the outcome: `None` → reason `no_video_no_kickoff_time`, `HTTPStatusError` → reason
  `advanced_videos_error` (was `endpoint_error`). The re-sync calls `get_basic_match_info_if_video`.
- wilson tests bind the real dpc methods to a mocked client (`functools.partial(SmrtStatsApiClient.<method>,
  client)`), so the mocked `get_basic_match_info` still drives the no-video cases.
- `pirlo release` has no `--dry-run`: the flag becomes a pipeline variable and GitLab refuses it (nothing runs).
  `uvx pirlo` needs `--python 3.13` (3.14t fails to build `meteorjson`) and the internal index as `--default-index`.
- Relocking the provider lambdas with `-P data-provider-clients` drops the son prerelease (son → 0.115.2):
  leave their locks alone until the final son/dpc repin.

## Live QA with Vidic faked (2026-12-18, iter 2)

- Prod Vidic stays out of custom-stack QA with a TEMP `vidic_fake.py` in each lambda folder, installed in `app.py`
  right after `SonSettings()`. Patch the methods of the shared `son.clients.vidic.vidic_client` instance: Django
  imports son models (and their `from son.clients.vidic import vidic_client`) inside `SonSettings()`, so rebinding
  the module name is too late. `querydb` must answer `{'results': []}`, not `[]` (callers index `['results']`).
- Lambdas on a custom stack log to the group `wilson-<stack>` (JSON), not `/aws/lambda/<function>`.
- Deleting a match on a stack DB: `Events.match`, `RegisteredEvents.match`, `MatchStat.match` are `PROTECT`; delete
  those rows first. `MatchCreationStatus` has no FK to the match: delete it by (provider, provider_match_id).
- No SmrtStats match today has an `/advanced/videos` hour that differs from fixtures day + `kickoff_time`, so a live
  "video date wins" check cannot tell the two apart; unit tests carry it.
- Result: 759683 (no video) → 2026-12-05 12:00Z, 759641 (re-created, video) → 2026-11-03 13:30Z; QA note on wilson!3064.
