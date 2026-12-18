---
repo: [match-lifecycle, toni]
mr: [match-lifecycle!3]
verified_at: 2026-12-18
---

# match-lifecycle journal fed by Toni pipeline events

match-lifecycle!3 (Marthe, open on 2026-12-18) adds `match_journal_entry`: one appended row per
occurrence of a delivery step of a football match.

## Flow

- Toni's lambda `pulumi_iac/lambdas/football/pipeline_events/app.py` reads the DynamoDB
  `pipeline_status` stream and puts typed events (`skcr_models.pipeline_events`) on the bus
  `toni-football-pipeline-events-prod`, `source=skillcorner.toni`, `detail-type` = event name.
- Toni publishes only prod runs. The env of a run is the suffix of the main state machine in
  `data.execution_arn` (`football_main-<env>`), also for stage events.
- match-lifecycle Pulumi (`pipeline_events_config.py`) creates a rule on Toni's bus (prod stack only)
  for `stage.succeeded` + `run.succeeded`, targeting its own events SQS queue (DLQ on delivery failure).
- The consumer adapts the raw EventBridge body (`app/events/eventbridge.py`): `id` → `event_id`,
  `detail` → `data`. Handlers parse `detail` with tolerant local models (`extra='ignore'`), not the
  strict skcr_models contract. Step = stage name (`football_physical_v4`) or `football_main` for a run.

## Facts checked against Toni code

- For `*.succeeded`, the envelope `occurred_at` is `data.stopped_at`. If `stopped_at` is None the
  contract validation fails and Toni skips the event (logged), so no success is published undated.
- Stage times are second-precision UTC strings; run `stopped_at` is epoch ms.
- On a partial `PutEvents` failure, the stream record is retried and all its events are put again with
  new EventBridge ids. Dedup must be on content: `(match_id, step, ended_at)`.

## Review points (2026-12-18)

- `UNIQUE(message_id)` on the journal duplicates the `processed_event` claim done in the same
  transaction by `dispatch`; it can never fire.
- Env check via `rpartition('-')` breaks on hyphenated envs; compare the full state machine name.
  App `PIPELINE_ENV` and Pulumi `PIPELINE_EVENTS_ENV` are set independently; mismatch = silent drop.
- A queue has one policy: the rule's EventBridge policy and the SNS `EVENTS_SUBSCRIPTIONS` policy
  cannot coexist (the code raises). The fix is one merged policy in `events_config.py`.
- First prod promotion must deploy an image containing the handlers, or messages go to the DLQ.

## Local clone trap

`~/dev/skcr/match-lifecycle` local `main` diverged from `origin/main` (76 local commits, origin was
re-initialized from kickoff). Review MRs from `refs/merge-requests/<iid>/head`, not local main.
