---
repo: [wilson, data-provider-clients]
mr: [wilson!3064, data-provider-clients!60]
verified_at: 2026-12-23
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

## MR design (merged 2026-12-21, son 0.117.0)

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

## Prod rollout (merged 2026-12-21 15:59Z, lambdas deployed 16:50Z)

- Logs, 23 h before vs after: `FailedToGetBasicMatchInfoException` 250 → 0; `UnplayedMatchCreationException`
  269 → 209 (null score, blocked on purpose); `FailedToFetchPeriodTimesException` 799 → 959 and
  `FailedToFetchLineupsDetailsException` 432 → 600 (the expected side effect: matches exist before their video).
  No new error types. No "Re-synced match" or "SmrtStats match info unavailable" lines on day 1.
- How to check: both creation lambdas (`wilson-create_match_from_provider-prod`,
  `wilson-create_matches_from_provider_for_c-prod`) log JSON to the group `wilson-prod`, not `/aws/lambda/...`.
  Logs Insights filter `@logStream like /create_match/`, then `stats count(*) by message, errorType`; the
  "Unexpected error when creating …" lines carry `errorType`. Attempts log "Match not found. Creating match from smrtstats data...".
- Not checked: created match count and closure of the open errors need the prod DB. `skcr-prod-aurora` is
  publicly accessible (reader `skcr-prod-aurora-cluster.cluster-ro-…`, creds in Secrets Manager `/prod/wilson/DB_CREDS`,
  tables `api_*`), but the auto mode classifier blocks direct prod DB queries: the user must approve.

## Prod check after 48 h (2026-12-23)

- Creation works: `FailedToGetBasicMatchInfoException` 596 → 0 (48 h before vs after). Of 122 provider ids blocked in the
  24 h before the deploy, 112 now have a new match (id >= 2105100), 7 already had one, 3 log no creation error.
  The ticket example 756076 is match 2105140.
- **Gap: no lineup until the video exists.** 99 of the 127 new matches without a video log
  `FailedToFetchLineupsDetailsException`; all 127 log `FailedToFetchPeriodTimesException` (normal: no video offsets).
  The "No videos found" body still has the lineup (11 + 11), substitutions, goals and cards (3 matches read live), but
  `SmrtStatsApiClient.get_match_details` parses it as `AdvancedVideos`, which requires `videos`, `offsets`, `match_id`,
  `match_date` and the team ids/names → `ValidationError`. Ticket 4774 step 4 expected the lineup to load.
  A fix belongs in dpc; event times need `offsets`, so only the lineup is safe to load without a video.
- **None of the 127 has a complete lineup** (all fail the lineup completeness check at their last run). The other 28 are all
  CE 1259 and never call the provider for the lineup: `_create_lineups_core` fails before it, silently. It logs only
  `OperationException`s; any other exception goes only to `MatchCreationStatus.error_lineup`. Heimspiel does not run on
  CE 1259, so the likely cause is `CompetitionMatching.objects.get(...)` (missing or multiple row), not confirmed in the DB.
- A SmrtStats match gets its lineup when the video exists: the full payload then passes `AdvancedVideos`.
- Method: the old error lines do not carry the provider id. Take the last `advanced/videos/<id>` call of the same
  `requestId`; the new match id is in the "Video completeness check failed" lines (`match_id` + provider id in `error`).
  Timestamps have a 1 s resolution, so a few ids are attributed wrongly.
- Not checked: the stored `date_time` of the new matches (needs the prod DB).
