---
repo: [wilson, football, skcr-models, recognition-utils, team-recognition, ball-in-play, possession-physical, football-epv]
mr: [wilson!2968, football!1821, football!1851, football!1853, football!1798, football!1812, football!1824, skcr-models!103]
verified_at: 2026-12-17
source:
  - https://skillcorner.slack.com/archives/C0B4N7YJSH4/p1794305048037119
  - https://skillcorner.slack.com/archives/C0B4N7YJSH4/p1797419501666019?thread_ts=1794305048.037119&cid=C0B4N7YJSH4
---

# 3-period matches (golden goal in period 3): wilson and pipeline support

A golden goal in the first extra-time half ends the match with 3 periods (2 halves + 1 ET half). Notion task 4372. Context: [Configurable extra time half duration](configurable-extra-time-half-duration.md).

Status on 2026-12-14: done end to end, all merged. **2026-12-16: first prod run of a real 3-period match failed (see the first trap).**

- wilson!2968 (merged 2026-12-08, son 0.108.0): wilson accepts and serves 3 periods.
- skcr-models!103 (Kheo, merged 2026-12-08, 0.46.0): `Instructions.update_frames` accepts 2 to 4 period starts.
- football!1798 and !1812 (Paul Nantas, merged 2026-12-07/08): GI tasks pass `half_duration` and `extra_time_half_duration` to their packages.
- football!1821 (Kheo, merged 2026-12-10): 67 tasks + 3 step functions, 29 CV packages released as stables; the three "Check number periods" Choices route `[1, 2, 3]`.
- football!1824 (Adrien, merged 2026-12-11): `check_video_instructions` accepts `second_extra_time_period: null`. Prod match 2103694 (NCAA, one ET period) failed on this before the fix.

My own draft MRs (football!1769, skcr-models!98, recognition-utils!23, team-recognition!39) were closed unmerged and their branches deleted; the teams redid the fixes in their own MRs.

Decisions per Slack (#ncaa-integration thread, unverified in code):

- `extra_time_half_duration` is the theoretical duration from the competition edition (10 or 15). It never reflects a golden goal; the real end is the period end.
- `home_team_side` has one entry per period (3 for a golden goal in period 3). Do not assume the length: old runs can leave other lengths.
- Physical v3 does not deliver extra time; v4 does. Tracking and Dynamic Events v3 cover extra time. GI aggregates include extra-time periods (JB).
- Until the release, operators created golden-goal matches without extra time and tagged them "golden goal"; Aaron Danino keeps the list. These NCAA matches, and all NCAA matches with extra time, must be relaunched.
- Do not fake `video_provider` (e.g. `kheo`) to isolate test outputs: the pipeline then treats the match as a custom feed and fails on `VideoDataCollection matching query does not exist` in `Get GI quality index`.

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

## Where the pipeline assumed 4 periods (history)

Failure order met on dev before the fixes: `football_pre_processing` (`PeriodStartsCountError` from skcr-models), SFN period routing (period 3 dropped silently), recognition-utils `check_home_team_side_by_period`, team-recognition `GoalkeeperIdentificator`, ball-in-play `KeyError: 'period_4'` in `football_extrapolation_v3`, then possession-physical and football-epv (same read). football!1821 lists every task and package that changed.

## Traps met during QA

- **"Check number periods" crashes on 3 periods in prod (open, 2026-12-16)**: prod run of 2101062 (`20261112_WV Mountaineers_Carolina`) failed in `football_homography-prod` with `States.Runtime: Invalid path '$.result.video.second_extra_time_period.start'`. wilson serves `second_extra_time_period: null` for 3 periods, and an ASL Choice on a path *through* a null object (`.start` of null) is a runtime error, not a `IsNull: true` match. The first rule of the three Choices (football!1821) is `second_extra_time_period.start IsNull false`, so it never reaches the 3-period rule. Same Choice in `homography`, `tracking_and_bih` and standalone `relaunch_from_players_tracking_with_events/players_tracking`. Fix: test `$.result.video.second_extra_time_period` (the object) with `IsNull`, or guard with `IsPresent`/`And`. Python consumers (`check_video_instructions`, shot replay `.get()`) already handle null. Fix in football!1851 (open): rule order 2 periods (`first_extra_time_period.start` null) → 3 periods (`second_extra_time_period` object null, new shape) → 3 periods (`second_extra_time_period.start` null, old shape `{start: null, end: <match end>}` still in older `video.json` files, e.g. dev copy of 2101062 written 2026-12-09) → 4 periods. Validated on custom stack `mr-1851`: full `football_main` runs of 2261 (2 periods), 2101062 (3) and 2070668 (4) all SUCCEEDED, and homography + tracking_and_bih took the matching `N periods` branch. The 2101062 run rewrote its dev `video.json` with the null shape, so both shapes are covered (old shape by an earlier homography-only run). Children of a custom-stack main run are named `<match>-<uuid>` (no requester), so filter `list-executions` by match id, not by user. AWS TestState (`stepfunctions test-state`) is AccessDenied for the Common-Role profile, so a Choice can only be checked by a real execution. Follow-ups in !1851 (2026-12-17): a first rule `first_extra_time_period IsNull true` → 2 periods (review suggestion; wilson never serves null there, so no run covers it), and Paul Nantas's physical v4 fix (football!1853, cherry-picked): `physical_v4/app.py` passes `kwargs.extra_time_half_duration` to `PhysicalV4Algo` (physical-data-v4 ≥ 0.2.9), so with ET half = 10 the P4 physical events start at minute 100, not 105. Check it in `s3://skcr-football-data-raw-<region>-<env>/physical/physical_events/4/0/csv/<match>.csv.gz`: min `minute_start` per `period`. A launch kwarg `extra_time_half_duration` overrides the CE value in `start_sfn` (dev 2070668 CE value is 15, so pass 10 at launch). Rerun on `mr-1851` at 96794d91: 2261 {0,45}, 2101062 {0,45,90}, 2070668 {0,45,90,100}, all SUCCEEDED.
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
