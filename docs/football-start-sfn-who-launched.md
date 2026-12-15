---
repo: [football, skcr-models]
mr: []
verified_at: 2026-12-15
---

# Who launched a football run (start_sfn) + negative player times

## Find the requester of a football pipeline run

- `football-start_sfn-prod` logs to log group `football-prod`. Stream names start with the
  date: `2026/12/15/football-start_sfn-prod[$LATEST]<id>`. Sentry's "cloudwatch logs" context
  gives the stream; a filter with only `football-start_sfn-prod[...]` returns "stream does not exist".
- The `Kwargs updated: {...}` line carries `'requester': '<user>'` and `'match_name'`.
  Filter: `--log-stream-name-prefix '<date>/football-start_sfn-prod' --filter-pattern '"Kwargs updated"'`.
- That line comes **after** EKS sizing. If start_sfn crashes in sizing, no requester is logged and
  no SFN execution exists (start_sfn starts it). Then infer from neighbouring runs in the same
  seconds (batch relaunches come from one requester).
- JSON-filter by match: `--filter-pattern '{ $.match_id = 231 }'`.
- `aws stepfunctions list-executions` returns `startDate` with `+01:00`; a JMESPath string
  compare against `...Z` silently misses the window.
- Profile: `Production.Skcr-Software-Common-Role`, us-east-1. Sentry API: `SENTRY_TOKEN` in
  `~/.bashrc`, `GET https://sentry.io/api/0/organizations/skillcorner/issues/<id>/events/latest/`.

## Negative player times break MatchInfos

Sentry 7901239941 (2026-12-15): `ValidationError: 69 validation errors for MatchInfos` in
start_sfn, `eks_sizing.get_wide_shot_ratio`. Match 231 (`20180606_Norway_Panama`)
has `match_data.json` player and sequence times like `'-1 day, 7:28:06.700000'`, which is `str()` of a
negative timedelta. `skcr_models.football.player.parse_timedelta` only splits `H:MM:SS`, so
`int('-1 day, 7')` fails. This is bad stored data for that old match, not a regression.
`shot_checks.get_wide_shot_ratio` builds the same model and would fail too.
Run was part of victor_vincent's ~4,900-run historical relaunch (15:20–15:40 UTC).
