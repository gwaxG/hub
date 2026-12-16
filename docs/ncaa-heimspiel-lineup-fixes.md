---
repo: [wilson, data-provider-clients]
mr: [wilson!3062, wilson!3065, wilson!3076, wilson!3080, wilson!3066, wilson!3064, data-provider-clients!60]
verified_at: 2026-12-15
source:
  - https://skillcorner.slack.com/archives/C04GQ2WFH6V/p1796916085876599
  - https://skillcorner.slack.com/archives/C04GQ2WFH6V/p1797265985448569
  - https://skillcorner.slack.com/archives/C0C0G2KR1GF/p1796921691821909
---

# NCAA Heimspiel lineup fixes (Dec 2026)

Heimspiel gives no positions for NCAA (and sometimes no shirt numbers). Starters
are stored as role `SUB` with `start_time` 00:00:00; that state is what wilson
uses to import subs and red cards (instructions). Several fixes, tracked in
#metadata-x-backoffice.

## Tickets → MRs

| Task | Topic | MRs | State (2026-12-15) |
|---|---|---|---|
| 4772 | Re-entries: subs import overwrote a starter's 00:00 start_time with the return time | wilson!3062 (son 0.111.1), lambdas relock wilson!3065 | merged, prod |
| 4748 | Gaffer save turned no-position starters into SUBs | wilson!3076 (back, son 0.111.2), front on `feat/tbd-starters-lineup` (Matthias), lambdas relock on son 0.112.0 wilson!3080 | merged, not tested end to end |
| 4773 | Create instructions right after a manual video add + BO "pull instructions" button | none yet | To Do (Andrei; Marthe/Matthias for the button) |
| 4774 | SmrtStats: create matches from `/fixtures` when `/advanced/videos` has no metadata | dpc!60, wilson!3064 (draft) | in review, low priority |

"Point 1" (lighter lineup guard before instructions, wilson!3066) was a false
alarm and was closed: the guard was already right.

## Decisions

- A re-entering player keeps the position and start_time of his **first** entry
  in the lineup; end_time = last exit. Each entry stays in the substitutions.
  Same as manual entry in Gaffer/Forest.
- `TBD` exists only in the Gaffer contract (BFF): a `SUB` at 00:00:00 is exposed
  as `TBD`. Nothing changes in the DB. Launch stays blocked while a TBD remains
  (it is a SUB with playing time → lineup check fails).
- Moving a player from TBD to SUB in the UI deletes his instructions/events.
- Shirt numbers are needed before instructions go to Vidic (incomplete
  instruction otherwise).
- Clean modelling ("not yet known" / draft lineup state) is backlog tech debt
  (Arnaud); no work until NCAA pressure drops.

## Ops workflow to validate (per Slack, unverified end to end)

1. Match auto-created from Heimspiel.
2. Lineup imported: subs → `SUB`, starters → `TBD`, numbers maybe missing.
3. Operator adds missing numbers (ideally positions too) before the video.
4. Operator adds the video and period starts.
5. Cron creates instructions; operator adjusts positions, then launches.

Test it on a gaffer env (gaffer2/3/4, ask Marthe); the match creation lambdas
must be deployed there, they may be missing on dev envs.

## 4773 scope (from the ticket)

- Manual video + period starts must trigger the same instruction creation as
  the automatic provider flow (SICS/SmrtStats); the cron (~3 h) stays fallback.
- On-demand pull: only subs + red cards, never overwrite operator positions or
  numbers; must accept a lineup stamped `skillcorner`, not only `heimspiel`;
  idempotent with the cron; clear failure reasons.
- Launch from Gaffer on a gaffer env: [football-personal-stack-data-routing.md](football-personal-stack-data-routing.md) (gaffer envs section).
