---
repo: [wilson, football, gaffer, gaffer-front]
mr: [wilson!3084, wilson!3041, football!1719]
verified_at: 2026-12-17
---

# Wilson launch checks and the `period_starts` removal (task 2266)

How a launch is checked after wilson!3084 (open on 2026-12-17, reviewed), and what that MR removed.

## Where the checks run

- `Match._launch_football_pipeline_lambda` runs `run_checks(..., strict_checks=True)` **synchronously in Wilson**
  before it invokes the football lambda. A refusal is an immediate error for Gaffer or Forest.
- `launch_metadata_checks` checks the **timeline** (period frames, consecutive start/end,
  `check_period_start_gap_events`, lineup integrity on frames) only when `vidic_video_id` is given
  (ADR 0019: timeline read from the launched video's Vidic doc). Without it, `timeline=False` and the period
  checks are left to football's `pipeline_checks_before_start` lambda, which runs once the doc is resolved.
- Callers that pass `vidic_video_id`: Gaffer `matches/{id}/videos/{id}/launch`, custom relaunch kwargs
  (`get_custom_video_kwargs_for_relaunch`, also Forest custom/with-params). Forest's classic "launch match"
  passes none, so after !3084 its period/gap refusals happen in the pipeline `Checks` state, not in Forest.

## What !3084 removes

- `period_starts` sent at launch (football ignores it since football!1719: `start_sfn` and
  `match_instructions` log "Ignoring period_starts"); football also refuses `video_filepath` runs.
- `run_checks` `video_filepath` branches (`custom_checks`, `check_video`, `check_periods_count`).
- ADR 0016 launch re-timing (`retime_timeline_from_vidic`, `retime_wilson_timeline`); ADR 0016 → Superseded by 0019.
- `LaunchedVideoIncomplete` (409 `launched_video_incomplete`): no reader in gaffer-front or the gaffer BFF.
- Wilson route `matches/{id}/launch`. gaffer-front only calls the video route; the BFF (`gaffer` repo,
  `app/routes/gaffer.py`) still relays `/matches/{pk}/launch` → 404 after merge, removal is a follow-up.
- Kept: `periods_start_frames.json` (Gaffer saves write it; public dynamic events API, Forest video,
  `match_serializer`, Vidic backfill read it).

## Review traps found

- son version race: main released `v0.113.0` on 2026-12-16 while the branch also bumped to 0.113.0 — rebase
  and take the next free minor (see [son release on merge](son-release-on-merge.md)).
- Football checks lambda son pin (0.112.0 on 2026-12-17) decides which `run_checks` the pipeline runs;
  Wilson's own launch uses Wilson's son.
