---
repo: [wilson]
mr: [wilson!3056]
verified_at: 2026-12-18
---

# Physical check v3 bypass (`physical_check_v3_bypassed`)

Staff-only flag on `DataCollection` (one-to-one with `Match`). It serves a match's v3
physical metrics despite a failed physical check. Setting it does **not** rewrite the
S3 `physical_check` file, so every endpoint must read the flag itself.

## Censoring rule (same on both endpoints)

`physical_check_passed OR (bypassed AND physical_check_passed IS NOT NULL)`

- A graded player (flag present, pass or fail) is served when the match is bypassed.
- A player missing from the check file (NaN after the merge) stays censored, even when bypassed.
  So `passed = True` is wrong; the S3 code uses `passed |= flag.notna()`.

## Where it is read

- `/api/physical/` (ClickHouse): `physical_check_v3_bypassed_match_ids` in
  `api/views/physical_v3_helpers.py`. ClickHouse cannot read the flag, because
  `api_datacollection` is not in the ClickPipe, so match ids are inlined.
- `/api/match/{id}/physical/` (S3): `PhysicalV3View._is_check_bypassed` →
  `_censor_failed_check(..., bypassed=...)` in `api/views/physical_v3_from_s3_view.py`
  (wilson!3056, open on 2026-12-18).
- `/api/match/{id}/custom/physical/`: never bypassed, because the flag belongs to the classic run.
- v4 (`data_version=4.0`) has no check censoring.

## Trap: how the view tells custom from main

`PhysicalV3View` uses `request.provider`, which `HasMatchOrCustomBase.has_permission`
(`api/utils/permissions.py`) sets to `'custom'` on a custom path. When a staff user has
no custom grant, `IsAdminUser` lets the request through and `provider` stays unset. The
custom route then serves the main file, and since !3056 that file can come with the bypass
applied. This affects staff only. Checking the path itself (`'custom' in request.path`)
would be more robust.
