---
repo: [football, wilson]
mr: []
verified_at: 2026-12-18
---

# Football provider events fetch (sics_events.json / smrtstats_events.json)

Which provider event files the football pipeline writes to S3, and what decides it.

## Rule

The `pre_processing/provider_events_and_formations` lambda (football) writes one file per
provider, each on its own:

- `MatchMatching(provider='sics')` exists → `sics_client.get_match_details_with_players` →
  `sics_events.json`.
- `MatchMatching(provider='smrtstats')` exists → `smrtstats_events.json`.
- No matching, or the provider API call fails → the file holds `"to_ignore"`; the run goes on.
- Wyscout: only an existing S3 file is kept (no more API access).

The Gaffer "Automated match creation provider" setting plays **no** part. Heimspiel has no
events file; its sync can only create the SICS/SmrtStats `MatchMatching` rows from its own
provider ids (`son/clients/provider/match_utils.py`, `provider_matchings`), and the SICS cron
creates its own matching when it finds the Heimspiel-created match (`match_provider_manager.py`,
FOUND). So Heimspiel lineups + SICS video still gives `sics_events.json`.

## Both SICS and SmrtStats matched

Both files are written. Downstream steps read only one, picked by run kwargs:

- `player_reco_event_provider` → `recognition_with_events/event_synchro`.
- `gi_shot_event_provider` / `gi_goal_event_provider` (must be equal) → GI v3 / v4
  shots-goals sync and `gi_quality_check`.

Where wilson sets those kwargs was not checked.

Code: football `pulumi/aws/main/pre_processing/provider_events_and_formations/{app,utils}.py`
(main @ 5752e0e3).
