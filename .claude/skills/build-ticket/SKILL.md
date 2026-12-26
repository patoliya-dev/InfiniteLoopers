---
name: build-ticket
description: Turn a Jira ticket into specified, tested, committed code.
argument-hint: <TICKET-ID>
disable-model-invocation: true
---

# Build ticket $ARGUMENTS

You coordinate. The agents do the work. Give each agent only the ticket ID, the change name and what it must fix.
Run the steps in order. If there is no ticket ID, ask for one.

## Plan
1. **Specify**: run `analyst` (task: specify). If it returns questions, they are now a comment on the ticket. Ask the developer too. If answered, run it again with the answers. If not, stop.
2. **Approve**: show the summary, acceptance criteria, stages and the change folder path. **Stop and wait for approval.** For requested changes, run `analyst` again and ask again.
3. **Sub-tasks**: if new ones were approved, run `analyst` (task: create sub-tasks).
4. **Branch**: create branch `$ARGUMENTS` from `main`. If it exists, switch to it. Keep the uncommitted spec files.

## Build (repeat for each stage, in order)
5. **Implement**: run `developer` with this stage's tasks only.
6. **Test**: run `tester`. On failure, send the failures to `developer`, then test again.
7. **Review**: run `reviewer` for this stage. On FAIL, send the findings to `developer`, then repeat steps 6 and 7.
8. **Commit**: `$ARGUMENTS: <summary>`, adding `(<SUB-TASK-ID>)` if the stage has one. Do not push.
9. **Close**: if the stage has a sub-task, run `analyst` (task: finish) to move it to Done.

## Finish
10. **Archive**: use the `openspec-archive-change` skill so `openspec/specs/` matches the app. Commit it.
11. **Report**: run `analyst` (task: finish) to comment on the ticket: what changed, test results and commit IDs.

If a stage still fails after 3 fix rounds, stop and report. Never commit failing code.
When run again, skip stages already committed.
