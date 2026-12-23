---
repo: [gaffer, gaffer-front, wilson]
mr: [wilson!3103, gaffer!200, gaffer-front!306]
verified_at: 2026-12-22
---

# End-to-end Gaffer test env: front MR → per-MR backend → a Wilson env

How a PO tests a front MR against an unmerged Wilson branch (built for task 4902, Dec 2026).

## The chain

```
gaffer-front MR preview  https://<front iid>.mr.gaffer.skillcorner.com
   │ label backend::mr-<gaffer iid>   (read by scripts/delivery.py at pipeline time: rerun the MR pipeline)
   ▼
gaffer per-MR backend    https://gaffer-api-mr-<gaffer iid>.skillcorner.com   (ns gaffer-mr-<iid>, workloads-prod EKS)
   │ labels preview + wilson::<env>  (argocd-configs gaffer-mr-appset.yaml → WILSON_ENV; default gaffer1)
   ▼
Wilson env               gaffer1-4, e2e, dev, personal envs, or mr-<n> (gaffer ADRs 0006, 0007, 0010)
```

- The backend MR must be open, non-draft, with the `preview` label. A long-lived env MR is an empty commit
  on gaffer main, titled DO NOT MERGE (Marthe's `env/gaffer1-4` MRs !109-!112 follow this pattern).
- Keep the env MR current: !112 was 74 commits behind main (October image), so a current front would call
  routes it lacks. Open a fresh one (gaffer!200) rather than force-pushing someone else's branch.
- Per-MR backends scale to zero (KEDA HTTP add-on, 0/0 replicas when idle). The first authenticated request
  wakes the pod (about a minute). Unauthenticated calls get 401 from the gateway JWT check.
- Check the backend: `kubectl -n gaffer-mr-<iid> get deploy -o yaml` shows the image
  (`gaffer-branch:branch-<iid>-<sha>`) and `WILSON_ENV`. Common-Role cannot list httproutes or scaledobjects.

## Which Wilson env

- Wilson uses the **gaffer Vidic** only on `gaffer*` envs (`settings_base._vidic_env`). Every other env,
  `mr-<n>` stacks included, reads and **writes prod Vidic**: a Gaffer timestamp save there rewrites the prod
  Vidic doc of the match's video. Use a gaffer env for any UI test that saves timestamps.
- Deploy a branch to a gaffer env: `uvx pirlo deploy --project-name wilson --branch <branch> --env gaffer4`
  (CI env pipeline, `ENV=other`, `PAULUMI_CUSTOM_STACK_NAME=gaffer4`, moves the `gaffer4` tag). Check who
  holds it first (`pirlo status`, or the commit under `refs/tags/gaffer4`). Put it back with `--branch main`.
- gaffer2/3/4 are shared: on 2026-12-22 gaffer2 = Henri, gaffer3 = Melanie, gaffer4 = main (free).

## Seeding a Gaffer match from a local shell

- `SKILLCORNER_ENV=gaffer4 DJANGO_SETTINGS_MODULE=wilson.settings_local uv run --project . server/manage.py shell`
  reaches the gaffer4 Aurora (settings warn "invalid SKILLCORNER_ENV, fallback to dev"; the DB and
  `VIDIC_ENV=gaffer` still follow gaffer4).
- A Vidic call from that shell needs `VIDIC_AUTH_MODE=m2m`, else it asks for a Cognito user login.
- `son.vidic_instruction_push.push_match_events_to_vidic(match, video)` rewrites the video's Vidic periods and
  instructions from the DB, leaving out imprecise ones (`minute`, `period_end`, `untimed`). Gaffer reads
  event timestamps from Vidic, so this is how seeded imprecise events lose their timestamp.
- 4902 seed (match 2100375, Stanford - Cal, Xeatre video): script and test guide kept in `hub/tmp/4902-e2e/`.

## UI QA with screenshots (done 2026-12-23)

- A Gaffer login can be reused headless: open a headed Playwright `launch_persistent_context` once for the
  user to log in (needs the display, so outside the command sandbox), then run each step headless with the
  same profile inside the sandbox and save `page.screenshot` files. Pin `UV_PYTHON=3.13.4`: uv's default
  free-threaded 3.14 segfaults (exit 139) on `sync_playwright`. A long-running exec server was refused by the
  auto-mode classifier; one short script per step works.
- A Gaffer multi-video save **rewrites every instruction row with a new id**: seed/reset scripts must find
  events by their players, not by id.
- Seed data must keep the lineup consistent: an untimed re-entry followed by an imprecise sub-out of the same
  player makes Gaffer refuse the save (`sub_out_player_not_in_field`), because the imprecise event keeps its
  approximate frame and the untimed one has none.
- Result for 4902: 11/11 acceptance criteria passed; proofs and screenshots in `~/qa/mr_3103/`.
