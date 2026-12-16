---
repo: [wilson]
mr: [wilson!2875, wilson!3083]
verified_at: 2026-12-16
---

# Heimspiel split seasons and 1-to-N CE mapping

Heimspiel exposes one "season" (provider CE) per phase for many Latin American leagues. SkillCorner models one
CompetitionEdition (CE) per year. Facts from read-only Heimspiel calls and the dev DB on 2026-11-12.

- Heimspiel competition 100 is **Peru** (2026: 113359 Apertura + 123460 Clausura, 153 matches each, no shared match ids).
  Chile is competition 98, single 2026 season 112378 (SC CE 1406).
- Splits: PER/PAR Apertura+Clausura; COL Apertura + Apertura Playoffs + Clausura; URY Apertura/Intermedio/Clausura;
  ARG/MEX/CRI Apertura and Clausura each with Playoffs; MLS/BRA/ECU season + Playoffs. SmrtStats and Wyscout: one CE per season.
- Dev DB already has separate "X Clausura" SC CEs holding the Clausura ids (1750 PER, 1751 COL, 1752 PAR, 1753 URY,
  1756 ARG, 1763 URY Intermedio). Moving them into the base CE is out of scope of Task 4107.
- Heimspiel season dates cover the whole year; Clausura "Round N" collides with Apertura; Playoffs use matchday 0/1/2.

## wilson!2875 (Task 4107), scope widened 2026-11-20
- Migration 0290 drops unique `(competition_edition, provider)` on `CompetitionEditionMatching`, keeps
  `(provider, provider_competition_edition_id)`. son 0.103.0.
- N is used by `create_provider_matches_from_ce` (both CE creation lambdas), the Heimspiel metadata cron
  (`update_created_matches`, keyed by the tuple of a CE's matchings) and `force_match_metadata_update`.
  Helper `get_provider_matches_for_competition_editions`: fetch each distinct id once, dedupe by provider match id,
  skip+log a failed fetch, raise only if all fail, re-raise `ApproachingTimeoutError`. SICS keeps one call.
- Gaffer and Forest are adapted too (user, 2026-11-20; on 2026-11-19 they were kept unchanged): Gaffer CE create/update
  rejects only a repeated `(provider, id)` or a repeated matching id (409 still for an id owned by another CE).
  Forest launch-match sends `provider_competition_edition_ids` (plus the lone id for 1-1) to `create_match_from_provider`,
  which searches every listed CE; refresh-events fans out. Public serializer returns the oldest matching.
- **gaffer-front is out of scope** (user, 2026-11-20): its CE form still allows one matching per provider (`isProviderRepeatable` only on stadiums); a
  one-line frontend change is needed before users can add a 2nd edition in the UI.
- QA trick for Forest actions that invoke a lambda `InvocationType='Event'`: run the action locally
  (`SKILLCORNER_ENV=<stack> manage.py shell`) with `boto3.client` patched to replay the payload `RequestResponse` on
  the stack lambda (local `settings.ENVIRONMENT` is `local`: rewrite the function name). Gaffer views run in-process
  with DRF `force_authenticate` on a staff user, no password needed.
- `ProviderMatchCreationReport.save` skips a report equal to the previous one, so the lambda returns `report_id: null`.
- `update_matches_metadata` is an ECS task (`ecs/management/commands/update_matches_metadata.py`, IaC
  `pulumi/aws/management/update_matches_metadata/ecs_task_config.yaml`, every 6 h, prod+dev only); on a custom stack run
  it by hand. The cron writes 2 `MetadataUpdateHistory` rows per checked match (fields + locked fields) by design.
- The SICS dry run on CE 1382 shows 10 `TransactionManagementError` failures on main too (pre-existing).
- Validated on custom stack `andrei` with COL 1382 (+HS 120131), MLS 1393 (+HS 132264) and Chile 1406; the two extra
  matchings were left in the andrei DB.

## Gaffer create-a-match-by-id with N provider CEs (wilson!3083, task 4446, open 2026-12-16)

- Gaffer `create_match_from_provider` sent one provider CE (`.first()`), so a match from another mapped CE was not
  found. !3083 sends `provider_competition_edition_ids` (all mapped CEs) and the scalar id only when exactly one is
  mapped; same pattern as Forest `api/forest/match.py` (~l.3171). Deployed lambdas already read the list.
- SICS ignores CE ids and lists by competition + season. With N mapped competitions Wilson sends no competition id,
  and `create_provider_match_from_id` skipped reading it from the match when a CE was mapped, so SICS was queried with
  `competition_id=None`. Fix: SICS always reads missing competition/season from the match.
- Review (2026-12-16): son bump 0.112.1 conflicts with main (0.113.0) and must become 0.113.1; for SICS the CE then
  comes from `provider_ce_ids[0]`, so a match from an unmapped SICS competition lands in the selected CE (no check);
  lambda input types `provider_competition_edition_id: int` vs list `list[str]`. The SICS fix needs the 3 match
  creation lambdas relocked on the released son.

