---
repo: [wilson, vidic]
mr: [wilson!3088]
verified_at: 2026-12-21
---

# J-League videos: move to the skcr-jleague bucket

J-League platform videos move from `skcr-algo/jleague/<guid>.mp4` to a dedicated bucket.

## Layout (vidic v2)

- Bucket: `skcr-jleague` in prod, `skcr-jleague-dev` in every other env.
- Normal matches: `from-platform/<guid>.mp4`. U21 matches: `from-platform-u21/<guid>.mp4`. Parts go to `tmp/`.
- Vidic `concat_jleague` tags each object with `match_name`. The tag is part of the delivery contract: Forest's dropdown hides an object without it.
- After an import, Vidic tags the object `AlreadyCopied`, so it leaves the Gaffer picker.
- Broadcasts still come from `skcr-jl-broadcast`. A later MR moves them, after J-League changes its replication destination.

## Wilson side (wilson!3088)

- The ECS task role gets the new bucket. Gaffer imports go through Wilson, and Wilson reads the S3 object (`resolve_source_s3_path`) before it calls Vidic. Without the grant, a Gaffer import fails.
- Setting `JLEAGUE_BUCKET_NAME` repeats the Pulumi env rule (prod vs `-dev`).
- In Gaffer, the `j_league` and `j_league_broadcast` origins still raise `NotImplementedError` (`_raise_if_origin_unsupported`). A Gaffer import uses origin `s3` with the full URI.
- The Forest add-video dropdown lists only `from-platform/`, so U21 videos never show there. `list_objects_v2` has no pagination, so it returns at most 1,000 keys.
- Merge order: vidic first, then wilson together with gaffer (gaffer !190).

## Stale piece

The Forest `jleague_video` collection (`server/api/forest/jleague_video.py`) still reads v1 `skcr-algo/jleague/status.json`. Vidic v2 replaced that file with the `JLeagueMatchDDB` table (`lib/vidiclib/.../jleague_match.py`; the seed script is `api/scripts/seed_jleague_ledger.py`). Match state is now at the vidic `GET /jleague/matches` route.
