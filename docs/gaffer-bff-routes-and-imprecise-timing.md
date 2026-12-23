---
repo: [wilson, gaffer]
mr: [wilson!3091, gaffer!199, wilson!2878, wilson!3103, wilson!3105, gaffer!201]
verified_at: 2026-12-23
---

# Gaffer BFF: new routes and Heimspiel imprecise timing on read

Findings from tasks 4773 / 4901 / 4902 (Dec 2026), read from wilson `server/gaffer` and the `gaffer` proxy repo.

## A new wilson Gaffer route needs a proxy change

- Repos: `workspace/skillcorner/software/gaffer` (proxy) and `software/gaffer-front`, not `devops/`.
- The proxy is not generic. Each wilson route is listed in `app/clients/wilson/endpoints.py` and
  `app/routes/gaffer.py`, with a test in `app/tests/test_gaffer_routes.py`. A new route needs all three.
- `GET` / `PUT /gaffer/matches/{pk}` pass through unchanged, so a new read-only field on the match body needs
  no proxy change. Wilson error bodies pass through untouched.

## Gaffer business errors

- Raise a `GafferBusinessError` subclass registered in `server/gaffer/errors/registry.py` (`ERROR_MAP`); the
  envelope renders `{code, detail, status, requestId}`.
- Per-row `errors[]` come from the `reasons=[...]` kwarg; every row carries the root code.
- One `SerializerMethodField` on `MatchFormSerializer` serves both GET and the PUT response; PUT input uses a
  separate serializer, so a read-only field there is ignored on input.

## Heimspiel pull internals (son `MatchProviderManager`)

- `EventsCreateReport.match_events_details` is always `[]`: count created events before/after instead.
- `is_lineup_events_complete` is true as soon as any non-period event exists and the consistency checks pass;
  it ignores which provider or operator created them.
- `_create_match_events_core` swallows exceptions and returns an ERROR report: rollback after its delete is
  not guaranteed by an exception, test it.

## Imprecise timing (task 4228) as stored

- `Events.timing_precision`: null (exact), `minute`, `period_end`, `untimed`, `reviewed`.
- `data.match_time = {period_index (1-based), offset_seconds}`; untimed events have no `match_time`.
- `minute` offset = start of the announced minute, stoppage folded in (67' 2nd half → 1260, 45+2' → 2760).
- `period_end` offset is stored as `(cap - 1) * 60` (2640 halves, 840 extra time), one minute before added time.
- dpc hard-codes period lengths 45/45/15/15; CE `half_duration` / `extra_time_half_duration` are not used there.
- Gaffer PUT rewrite (`match_timeline_sync._create_game_events`) keeps `timing_precision` for an event sent
  back without timestamp and sets `reviewed` once any timestamp is sent.
- Gaffer read: `_wire_fields` in `server/gaffer/services/match_videos_read.py` has the `Events` row.
- The legacy single-video save (`sync_match_timeline`, PUT without `videos`) refuses any game event without a
  timestamp; only the multi-video save (`sync_multi_video_timeline`) keeps an untimed imprecise event.
- Only the principal video's timestamp sets the frame: an event timed on a custom/secondary video only keeps
  frame None and its `minute`/`period_end` precision (it stays out of the principal Vidic doc).

## wilson!3103: `approximateTiming` on game events (task 4902 backend, Dec 2026)

- One read-only field per `timeline.gameEvents[]` (GET and PUT response, same `MatchTimelineSerializer`):
  `{precision, period, offsetSeconds}` for `minute` / `period_end` with a `match_time`, else null.
- `minute` = stored offset clamped at 0 (a sub at the period's first minute is stored at -60);
  `period_end` = stored + 60 = nominal end (2700 halves, 900 extra time; dpc caps ET at 105/120 even for
  10-minute NCAA halves).
- Contract "timed on any video → null": `get_game_events` nulls the field once `video_timestamps` is non-empty,
  which covers the secondary-only case above. Kept when `video_timestamps` is None (read failure) or `[]`.
- No proxy change (GET/PUT pass through). Front: gaffer-front `feat/heimspiel-imprecise-timing-banner` (Matthias).
- Tests run from the wilson root with `UV_PYTHON=3.13.4`; `uv run` inside `server/` builds a Python 3.14
  venv that fails on psycopg-binary.

## wilson!3105 + gaffer!201: Heimspiel instructions pull (4773 + 4901 BFF, Dec 2026, drafts)

Second attempt after !3091. QA passed 40/40 on mr-3105 at bbb898a7f (verifier note on the MR).

- Decisions (user): "already present" = any sub or sending-off from any source; yellow cards and goals never
  block and are never deleted; on a `skillcorner` lineup an incoming sub keeps an operator-set position;
  Heimspiel unfinished / not covered = 409 `heimspiel_instructions_not_available` with its own detail;
  auto-trigger on the Gaffer PUT only (period starts changed, `heimspiel` lineup, 5 s Heimspiel timeout,
  never fails the PUT); Forest stays on the cron. Unmatched Heimspiel player -> 500, kept for now (follow-up).
- son 0.118.0: `retrieve_heimspiel_events` returns `HeimspielEventsPull(reason, added_count, ...)`. Heimspiel
  is fetched once before the lock; guards re-checked under `Match.select_for_update(no_key=True)`.
  `create_match_events` takes the same lock (fetch first) for every provider; Forest refresh locks the Match
  first too (same lock order, no deadlock).
- The D1 filter, own-src full replace, shoot-out skip and per-period start check are scoped to
  METADATA_ONLY providers; SICS/SmrtStats unchanged except whole-pass rollback on failure.
- A successful pull must push to Vidic (`push_match_events_to_vidic(..., by_provider_match_id=False)`):
  Gaffer reads instruction timestamps from Vidic only, so without it the next save breaks.
- Moving the provider fetch out of the core's try lost the catch-all: keep `except Exception` around it in
  `create_match_events`, or a SICS timeout escapes the cron step and its MCS save.
- Follow-up after merge: repin son in `create_matches_from_heimspiel_for_competition_edition` and
  `create_matches_from_provider_for_competition_edition`.

### Backend review of wilson!3105 (2026-12-23, at 15bc8cb71, not posted)

- APPLIED on the branch the same day: the son diff went from +324/-103 to +67/-27. Guards, Heimspiel fetch,
  period-start check and shoot-out filter now live in the Gaffer service; `retrieve_heimspiel_events` is as on main
  and `HeimspielEventsPull` is gone (supersedes the son 0.118.0 bullets above). QA redone at 1215464bf: 45/45
  steps, responses equal to the run before the move, real concurrency proven (5 buttons, button vs cron step).
- What stays in son: `provider_match_details` argument on `create_match_events`, the Match lock after the
  fetch and before the conflict check, the Heimspiel-only conflict/replace rule, rollback on any non-success,
  the operator-position rule, `by_provider_match_id` on `push_match_events_to_vidic`.
- Tradeoff: without the son shoot-out filter, a shoot-out red card fails the cron's events step, as on main.
- `_has_operator_position` has no provider check: a Forest SICS refresh with "Overwrite" keeps the substitute's
  old position (main gives the outgoing player's). Fixed on the branch: Heimspiel only.
- The POST makes 3 sequential Heimspiel calls of up to 50 s under `match_videos_lock` (session advisory lock),
  against CloudFront's 60 s: a 504 can reach the operator while the pull still writes.
- With a video-provider lineup the button is available but always answers 409 (4901 wording; 4773 wants it only
  where Heimspiel supplies the lineups).
- Both match-creation lambdas pin son 0.117.3: the cron takes no Match lock until they are repinned.
- An MCS already marked `match_not_covered` refused the manual pull without asking Heimspiel again: fixed.
- Still open: the POST timeout, the button on video-provider lineups, the lambda repin.
- `uvx ty check --update-baseline` in a local venv drops unrelated entries: keep only the changed files' entries.

### Testing a wilson variant without touching the branch

- `git archive <sha> server pyproject.toml | tar x -C <scratch>`, then run the worktree's `.venv` pytest from the
  copy with `PYTHONPATH=$PWD/server`: it wins over the editable install.
- Two runs at once need separate databases: one plain run (`test_skilldata`), one with `-n 2` (`_gw0`, `_gw1`).
- Several PUTs in one Gaffer test trip zeal's N+1 detection (a 500): one save per test, or `zeal_ignore()`.

### QA on a custom stack

- Repeatable QA for !3105: `~/qa/mr_3105/scripts/run_all.sh` (DB reset, plan, concurrency, comparison with the previous
  run). To compare two runs, sort `players`, `matchings`, `warnings` and lineups: these API lists have no order.
- Extra-time happy path: match 2101702 pulls 28 instructions once Heimspiel player 2205654 (duplicate of 959275) is
  matched. No video-less NCAA match offers a usable red card.
- The mr stack DB is a prod snapshot wired to prod Vidic; 606/621 NCAA HS matches have a V2 video, so use
  video-less matches plus a fake V1 `Video` row (Gaffer Vidic code reads V2 only).
- The stack Aurora allows listed IPs only (security group on the cluster): a new home IP times out until the
  user adds it. ECS exec is off and Common-Role has no `ecs:RunTask`.
- Heimspiel event descriptions are `'Player Substitution'` / `'Red Card'` (son `ProviderEventType`).
- Many NCAA matches have a Heimspiel sub on a player without a matching or outside the lineup, and OT subs in
  period 3 (a 2-period PUT then gives `pull_unavailable`).

## wilson!3091 design (Heimspiel pull button, 4901 + 4902 BFF) — CLOSED UNMERGED 2026-12-22

wilson!3091 and the proxy route gaffer!199 were closed by the user on 2026-12-22 with their branches deleted
(QA had passed 35/35 on mr-3091, stack destroyed). Nothing of this reached main; the notes below describe the
dropped design and the traps, which still hold for a new attempt.

- `heimspielInstructionsPull` (GET + PUT response) and `POST gaffer/matches/<pk>/pull-heimspiel-instructions/`
  share one availability function in `server/gaffer/services/heimspiel_instructions_pull.py`.
- Read-only guards first (matching, video-provider lineup, prerequisites, instructions present, other-source
  events, 11 starters), then the Heimspiel fetch, then the son events step inside one `transaction.atomic`;
  the core's failure report is mapped to gaffer business errors and raised (rollback).
- Traps found: dpc raises `KeyError('competition')` when Heimspiel answers 200 `[]` for an unknown id; any
  non-period event from another source (operator yellow card) makes the son core refuse
  (`AlreadyExistingEventsFromAnotherProviderException`); httpx timeouts in the core are not wrapped by son.
- `approximateTiming`: `minute` = stored offset clamped at 0, `period_end` = stored + 60 s.
- QA needs a video row: a fake V1 `api_video` row avoids Vidic (Gaffer reads and the Vidic push use V2 only).
