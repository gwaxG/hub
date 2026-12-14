---
repo: [wilson, football, skcr-models, recognition-utils, team-recognition, ball-in-play, possession-physical, football-epv]
mr: [wilson!2968, football!1769]
verified_at: 2026-12-14
---

# 3-period matches (golden goal in period 3): what wilson accepts, what still blocks the pipeline

A golden goal in the first extra-time half ends the match with 3 periods (2 halves + 1 ET half). Notion task 4372. Context: [Configurable extra time half duration](configurable-extra-time-half-duration.md).

Status on 2026-12-14: wilson!2968 is merged (2026-12-08). The ticket is a wilson ticket: CV, Physical and GI adapt their own parts. football!1769 is still an open draft that only pins a son prerelease in `pipeline_checks_before_start` (its title is stale). The library MRs skcr-models!98, recognition-utils!23 and team-recognition!39 were closed unmerged. A 3-period match passes wilson and the pipeline Checks, then fails in `football_pre_processing` with `PeriodStartsCountError`. No green 3-period run exists.

## The shape

- 6 period events: p1 start, p1 end, p2 start, p2 end, p3 start, `@match` end.
- The last period never has its own end event; `@match` end closes it. Prod survey (18,718 latest matches, 2026-11-26): 18,600 with the 4-event shape, 117 with the 8-event shape, no other complete shape.
- `periods_start_frames.json` and `kwargs.period_starts` carry 3 starts. `Match.home_team_side` needs 3 entries.

## What wilson accepts (merged in !2968)

- `Events.check_period_events_count` accepts {4, 6, 8}. `check_period_events_extra_time_missing` requires p2 end and p3 start, and p3 end and p4 start go together (both or none).
- Rejected: period 4 without period 3 ("Missing period event", Gaffer launch HTTP 400), 7 events (p3 end plus `@match` end), p3 end without `@match` end.
- `checks_core.check_periods_count` accepts 3 starts.
- `VideoMinimalSerializer.get_second_extra_time_period` returns `null` for 3 periods. Before, it returned `{start: null, end: <match end>}`, which football reads as 2 periods.
- Forest ET check accepts "p3 start only". Gaffer short-period warning uses the CE `extra_time_half_duration`; a short period 3 only warns, the launch goes through.

Gaffer entry points (the endpoints did not change, only the checks they call):

- `PUT /gaffer/matches/<id>/` (match form save): `sync_match_timeline` builds the events from `period_events`, the end of the last item becomes `@match` end, then `_validate_timeline` runs the son checks. Not exercised on dev with 3 periods (the save writes to prod Vidic).
- `POST /gaffer/matches/<id>/launch/`: runs the pipeline checks. Tested on dev with three 3-period matches.

Known gap: `first_extra_time_period` is `{start: <p3 start>, end: null}` for 3 periods. Period 2 and period 4 fall back to the `@match` end, period 3 does not. The shot replay detector in football reads this field.

## Still open in the pipeline (handover list)

First failure: `football_pre_processing`, `PeriodStartsCountError: Invalid number of period bounds [...] (must be 2 for regular time or 4 with extra time)`.

Fixes that existed in the closed MRs (prereleases remain on the index):

- football SFN: the "Check number periods" Choice in `homography`, `tracking_and_bih` and standalone `players_tracking` must route to `[1, 2, 3]` when `second_extra_time_period` is null and `first_extra_time_period.start` is not. Today period 3 is dropped with no error.
- skcr-models: `Instructions.update_frames` accepts 2 or 4 period starts only.
- recognition-utils: `check_home_team_side_by_period` reads `period_4` when `period_3` exists.
- team-recognition: `GoalkeeperIdentificator` pairs periods 3 and 4.

Never fixed, found by GitLab blob search for `period_4` (snippets only):

- `skillcorner/prediction/ball-in-play`: `src/ball_in_play/utils.py:61`, `src/ball_in_play/save_data/data.py:175` and `:196`. Confirmed `KeyError: 'period_4'` on dev in `football_extrapolation_v3-dev`.
- `skillcorner/prediction/possession-physical`: `src/possession_physical/utils.py:53`, `src/possession_physical/save_data/data.py:99` and `:122` (near copy of ball-in-play).
- `football-epv`: `src/football_epv/format_predictions/epv_model.py:25` reads `home_team_side_by_period['period_4']`.

No crash expected, but the logic assumes 4 periods: `players-recognition` (pairs `period_3` with `period_4`), `gi-utils` (`PERIOD_OFFSET` up to `PERIOD_4: 105`), `team-recognition` goalkeeper "money time" (end of period 2 and period 4 only). Probably fine, they loop and skip missing names: `auto-events`, `gi-quality-check`, `event-synchronization-gi`, `touch-detection`. `physical-data-v4` is data-driven.

## Traps met during QA

- **Deploy order**: football must route on the *null* `second_extra_time_period`, so the wilson serializer change ships first (done).
- **4 → 3 period correction**: stale `homography_parts/*_period_4.*` and `tracks_players_parts/positions_post_cv_period_4.json` on S3 make homography post-processing raise `GuardiolaPartsMergeError`. `Match.home_team_side` also keeps 4 entries. A match first processed with 3 periods is not affected.
- `/api/match/<id>/` `match_periods` comes from the `period_playing_times` rows of the last successful run. It shows a stale period 4 until a 3-period run succeeds.
- Sub events after the shortened match end fail Checks ("Sub event outside of playing time").
- A local Django shell runs the son of its checkout. On `main` before the merge the serializer showed the old 2-period-like output; check `son.__file__`.
- Local `match.launch_metadata_checks()` stops on the Vidic check without `VIDIC_COGNITO_USERNAME` / `VIDIC_COGNITO_PASSWORD`.
- francli launches go through the Busquets FIFO topic with a dedup id per match/env; one launch was dropped with `QUEUED` printed and no execution. A retry worked. Cause not found.
- `uv lock` does not see a fresh prerelease until `--refresh-package <name>`.
- Private CV/prediction libraries are not in the hub mirror: `skillcorner/computer-vision/football/*`, `skillcorner/prediction/*`.

## Real golden-goal matches and dev state

Prod 2101062 (`20261112_WV Mountaineers_Carolina`) and 2101037 (`20261105_Bruins W_Badgers W`) are real golden-goal matches stored as 2 periods: their `@match` end is the end of regulation time, the extra time is not in the data. Prod was not changed.

Dev state left for review (10 fps frames):

| Match | p2 end | p3 start | `@match` end | Note |
|---|---|---|---|---|
| 2101062 | 85330 | 87560 | 91250 | real golden goal, period 3 = 6.15 min |
| 2101037 | 72860 | 76480 | 77650 | real golden goal, period 3 = 1.95 min |
| 2070594 | 64260 | 64700 | 72200 | real 4-period match cut by hand; original: p3 end 71920, p4 start 72150, `@match` end 78150 |

All three have 3 `home_team_side` entries (third = first, an assumption for the two real matches) and a 3-start `periods_start_frames.json` on `skcr-algo-dev`. Five stale period 4 part files of 2070594 were deleted there.
