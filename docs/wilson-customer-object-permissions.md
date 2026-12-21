---
repo: [wilson]
mr: []
verified_at: 2026-12-21
source: [https://app.notion.com/p/43a6552a98c980eea9e7edc028aed182]
---

# Wilson customer object permissions (granting by hand)

Customer data access is django-guardian object permissions: codename
`{team|match|competition_edition}_permission_{package}` on one object, given to a
user or a group (`GroupObjectPermission`). Levels combine with OR; a group grant
counts like a user grant. Codenames live in `son/models/{team,match,competition_edition}.py`
`Meta.permissions`; referee ones (`*_permission_referee_physical`,
`*_permission_referee_custom_physical`) came with Physical v4 (migration 0295).

Physical v4 reads grants in `physical_v4/pg_permissions.py` (`PostgresGrants`) via
`son.utils.DjangoGuardianWrapper`, cached per user/group for `CACHE_USER_TTL` = 60 s
(keyed on a perm version), so a raw `assign_perm` is visible within a minute.
Referee endpoints 403 early when the user has no grant at any level (`require_grant`).

Ways to grant:
- The Bench group save (`api/views/bench_admin/group.py`) **deletes every
  `GroupObjectPermission` of the group** and re-assigns from the request. It does not
  know the referee permissions yet, so saving a group in The Bench wipes hand-made
  referee grants.
- Forest bulk action "Add Competition Edition(s) permissions to a group"
  (`api/forest/competition_edition.py`, also group/team variants): enum built from
  `CompetitionEdition._meta.permissions`, but the committed `.forestadmin-schema.json`
  (checked 2026-12-21) still lists only the 8 pre-referee codenames, so the prod
  dropdown may not offer the referee ones.
- Local Django against an env DB: `SKILLCORNER_ENV=<env> uv run server/manage.py ...`
  with `guardian.shortcuts.assign_perm(perm, group, obj)`; verify with
  `get_objects_for_group(group, perm, klass=..., accept_global_perms=False)`.

Ticket 4904 (WE League Team group 1046, referee physical on 21 CEs) chose an
unmerged branch `fix/we-league-referee-physical-grant` with a one-shot command, dev only.
