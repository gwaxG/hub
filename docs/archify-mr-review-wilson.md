---
repo: [hub, wilson]
mr: [wilson!3084]
verified_at: 2026-12-17
---

# Archify MR review packs on wilson

How to build an Archify change pack (class + workflow views, code analysis vs main) for a wilson MR.
First used on wilson!3084 (see [launch checks and period_starts removal](wilson-launch-checks-period-starts-removal.md)).

## Checkout

- Never use the mirror: it is often dirty and on another branch. Fetch the MR head
  (`git fetch origin merge-requests/<iid>/head:refs/remotes/origin/mr-<iid>`) and
  `git worktree add --detach <scratch>/wilson-mr<iid> origin/mr-<iid>`. Remove the worktree after.
- Base = `git merge-base origin/main HEAD`. `pr preflight --base origin/main --head HEAD --init <dir>` pins both SHAs.

## Candidate traps

- `meta.repository.url` must be HTTPS (`https://gitlab.com/skillcorner/software/wilson.git`, `provider: gitlab`).
  The SSH origin fails with `repository-evidence/links-unsupported` in web link mode.
- Set `base_revision` = merge-base. Sources of `change: "removed"` types/nodes are verified at the base;
  everything else at the head. A modified type that lists removed methods cites head lines.
- Run `finalize` from the hub root so `meta.output` (`.archify/...`) is inside the working directory;
  pass `--repo-root` = the detached worktree.
- Football nodes cannot carry sources (other repo): leave them without `sources`.
- GitLab: `pr build --platform gitlab` (single-theme SVG). Attach only on request (`pr attach <mr-url> --dry-run` first).

## Code analysis

- Unscoped `code-analysis prepare <wilson>/server` (987 py files) ran 14+ min at 100% CPU without finishing: stopped.
- Use the pinned compare instead, one run per changed package:
  `code-analysis prepare <worktree> --base <merge-base> --head <head> --scope server/gaffer --language py`.
  `server/gaffer` (106 files) and `server/son` (141 files) take ~4 s each and report new/fixed findings vs base.
