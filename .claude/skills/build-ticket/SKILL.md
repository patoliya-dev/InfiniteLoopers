---
name: build-ticket
description: Turn any Jira ticket into specified, tested, committed code and a Jira comment.
argument-hint: <TICKET-ID>
disable-model-invocation: true
---

# Build ticket $ARGUMENTS

You coordinate. The agents do the work. Give each agent only the ticket ID, the change name, the project folder and what it must fix.
Do not read code or diffs yourself. Run the steps in order. If there is no ticket ID, ask for one.

## Plan
1. **Check**: run `npm run doctor`. Stop on any FAIL. On a WARN, tell the engineer what is missing and the command that fixes it, and ask once: add it now, or go on without it. If no Jira tool is available or signed in, stop and ask them to run `/mcp` and sign in to `atlassian`.
2. **Branch**: switch to `$ARGUMENTS` if it exists. Otherwise create it from the latest `main`.
3. **Specify**: run `analyst` (task: specify). If it returns questions, they are now a comment on the ticket. Ask the engineer too. If answered, run it again with the answers. If not, stop.
4. **Approve**: show the summary, project folder, stack, anything to install, settings and keys the app needs, assumptions, acceptance criteria, stages and the change folder path. **Stop and wait for approval.** For requested changes, run `analyst` again and ask again.
5. **Tools**: if a needed system tool is missing, give the engineer the install command and wait. Never install system software yourself.
6. **Sub-tasks**: if new ones were approved, run `analyst` (task: create sub-tasks).

## Missing keys
Never ask for a key in chat and never read a `.env` file. Name what is missing, ask the engineer to run the setup command in a terminal, and wait until they say it is done.

## Build (repeat for each stage, in order)
7. **Implement**: run `developer` with this stage's tasks only.
8. **Test**: run `npm run setup -- projects/<app> --check`. If it reports MISSING, ask for those settings as described above. Then run `tester`. On failure, send the failures to `developer`, then run `projects/<app>/test.sh` yourself. Do not run `tester` again unless tests are missing.
9. **Review**: run `reviewer` for this stage. On FAIL, send the findings to `developer`, then repeat from `test.sh`.
10. **Commit**: `$ARGUMENTS: <summary>`, adding `(<SUB-TASK-ID>)` if the stage has one.
11. **Close**: if the stage has a sub-task, run `reporter` (task: close sub-task).

## Finish
12. **Archive**: use the `openspec-archive-change` skill so `openspec/specs/` matches the app. If it offers to sync the specs, sync them: the engineer already approved them. Check with `npx --no-install openspec validate --specs --no-interactive`, then commit with the same message format.
13. **Report**: run `reporter` (task: publish). The Jira comment is required. The push and PR are optional: if they fail, tell the engineer why and finish.

If a stage still fails after 3 fix rounds, stop and report. Never commit or push failing code.
When run again, skip stages already committed.
