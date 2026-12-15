---
name: takeover-loop
description: Take a list of SkillCorner MRs and their tickets, review them, and decide whether they are ready to merge. If ready, say so in one message. If not, show the gaps and the proposed work, ask the user for a go, then run the feature-loop agents (Python Backend Engineer, code-reviewer, prerelease-planner, qa-planner, qa-verifier) on the existing MR branches until they are ready. Use when the user gives MRs (and tickets) to check or finish, asks "is this ready to merge", or runs /takeover-loop <MRs> <tickets>.
---

# takeover-loop

You (the main session) are the **conductor**, as in `feature-loop`. This skill adds a readiness review in front of
it. After the user's go, the work follows `feature-loop` Phases 2–4, its failure table and its hand-off, on the
**existing** MR branches. The mechanics (pirlo, pinning, envs, QA runner) live in `dev-workflow`.

## State

`~/.cache/skillcorner-dev/<slug>/` (slug from the main ticket, or `mrs-<iid>-<iid>`): `state.md` holds the
MR ↔ ticket map, branches, worktrees, standing approvals and the iteration log. Review outputs go in `review/`.

## Phase 1: Intake

1. Resolve every input: MR URLs or `<project>!<iid>` → project, iid, source branch, head SHA, draft flag.
   Tickets (Notion / GitLab / Slack / pasted text) → acceptance criteria.
2. Map each MR to its ticket(s). An MR with no ticket is reviewed against its own description. A ticket with no MR
   is a gap ("ticket part not implemented").
3. Order the MRs by release chain: libs → son → wilson → football.
4. Rename the session to `[Takeover] <semantic name>`, where the semantic name is the main feature or the solved
   problem (e.g. `[Takeover] Player re-entry substitutions`). Use `mcp__ccd_session_mgmt__set_session_title`
   (load it with `ToolSearch` if deferred).

## Phase 2: Review (read-only, agents in parallel)

For each MR, spawn in one message:

- **`code-reviewer`**: ticket, MR description, `git diff origin/main...<branch>` from a read-only worktree.
  Not the author's reasoning. Returns blocking and non-blocking findings.
- **`tech-explorer`** (once for the set): cross-repo contracts between the MRs, the release chain, the runtime
  names that QA needs.
- **`football-explorer`** (skip for purely technical tickets): does the change meet the ticket in domain terms,
  which edge cases are missing.

Check these yourself, deterministically (GitLab API / `git`):

| Check | Not ready when |
|---|---|
| CI | last pipeline on the head SHA is not green (required jobs only; CodeRabbit is not a gate) |
| Mergeability | conflicts with `main`, or the branch is behind and the rebase fails |
| Threads | unresolved discussions |
| Libs | lib change without a version bump + `uv.lock` |
| Pins | a consumer spec names a lib version that is not released and not in this MR set; a prerelease in a `pyproject.toml` spec (prereleases may appear only in `uv.lock`) |
| Release order | a consumer MR would merge before the lib it needs |
| Validation | a behaviour change with no evidence: no QA note on the MR and no test that covers it |

## Phase 3: Verdict

Write `review/verdict.md`: per MR, **ready** or **not ready** with the blockers (finding, `path:line`, source).

- **All ready**: tell the user in a short message: "All N MRs are ready to merge", with the clickable MR links in
  merge order and the remaining non-blocking notes in one line each. Do not open panes, artifacts or pages.
  Stop here.
- **Not ready**: show, per MR, the blockers and the **proposed work**. Classify each item:
  - **code**: a change on the MR branch (engineer ⇄ reviewer).
  - **validation**: deploy + QA only (prerelease-planner, QA agents), no code change.
  - **user**: only the user can do it (answer a product question, resolve a thread, merge a lib first).

  Then ask for the go with `AskUserQuestion` (approve all / pick items / stop). Ask in the same question
  the standing approvals that `feature-loop` Phase 1 gate asks (QA cap, `dev` deploy). Do nothing until the user
  answers.

## Phase 4: Fix loop (after the go)

1. Write `plan.md` from the approved items only, in release order, in the `feature-loop` format.
2. Worktree per MR on its **existing** source branch (never the workspace mirror, never a new branch or MR).
   Run `git fetch` first; the user may have squashed the branch.
3. Run `feature-loop`:
   - **code** items → Phase 2 (engineer ⇄ reviewer), then Phases 3 and 4.
   - **validation** items only → Phases 3 and 4.
   - Failures follow the `feature-loop` failure table and its 3-iteration cap.
4. When QA passes, run **Phase 2 and 3 of this skill again** on the new head SHAs. That is the final gate. Report
   with the `feature-loop` hand-off (MRs, what changed, how it was validated, what's left), and update each MR
   description with the `mr-description` skill.

## Never

Merge an MR, mark an MR ready, push to `main`, open a new MR for a fix that belongs on an existing one, resolve
other people's threads, or start Phase 4 without the user's go.
