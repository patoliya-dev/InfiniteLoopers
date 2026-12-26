---
name: build-ticket
description: Turn any Jira ticket into specified, tested, committed code and a Jira comment.
argument-hint: <TICKET-ID>
disable-model-invocation: true
---

# Build ticket $ARGUMENTS

You coordinate. The agents do the work. Give each agent only the ticket ID, the change name, the project folder, the current stage with its task numbers and acceptance criteria, and what it must fix.
Do not read code or diffs yourself. Run the steps in order. If there is no ticket ID, ask for one.

## Restarting a run
If branch `$ARGUMENTS` already exists, find out what is done before doing anything, and skip it:
- **Spec:** done if `npx --no-install openspec validate <change> --strict --no-interactive` passes and `tasks.md` exists. Run `node scripts/guard.mjs --status` to see whether it is approved. If not, go to Approve.
- **Sub-tasks:** created if their IDs are in `tasks.md`.
- **Stages:** done if committed (`git log main..HEAD --oneline`). For a stage in progress, `handoffs.md` shows the last step and open findings.
- **Archive:** done if the change is under `openspec/changes/archive/`.
- **Report:** always run it. The reporter does not repeat a comment.
If `handoffs.md` and Git disagree, trust Git.

## Plan
1. **Check**: run `npm run doctor`. Stop on any FAIL. On a WARN, go on, and repeat it with the command that fixes it when you ask for approval. If no Jira tool is available or signed in, stop and ask them to run `/mcp` and sign in to `atlassian`.
2. **Branch**: switch to `$ARGUMENTS` if it exists. Otherwise create it from the latest `main`.
3. **Specify**: run `analyst` (task: specify). If it returns questions, they are now a comment on the ticket. Ask the engineer too. If answered, run it again with the answers. If not, stop.
4. **Approve**: show the summary, project folder, stack, anything to install, settings and keys the app needs, assumptions, acceptance criteria, stages and the change folder path. End with: reply "approve $ARGUMENTS" to start building. Ask in a normal message, not a question dialog, because a hook records the reply. **Stop and wait for approval.** For requested changes, run `analyst` again and ask again.
5. **Tools**: if a needed system tool is missing, give the engineer the install command and wait. Never install system software yourself.
6. **Sub-tasks**: if new ones were approved, run `analyst` (task: create sub-tasks).

7. **Baseline** (existing app only): run `npm run setup -- projects/<app> --check`, then `projects/<app>/test.sh`. If it fails before any change, show the engineer the failures and ask whether to fix them first. A new app has no baseline: its first task creates the setup files.

## When to stop
Stop only for: questions about an unclear ticket, approval of the spec, a missing required tool or key, a failed Jira sign-in, or 3 failed fix rounds. Otherwise keep going to the end without asking. Do not ask "should I continue?" and do not ask for permission to run commands. If a hook blocks a command, use a safe way to reach the same goal.

## Passing findings on
Agents reply with the handoff block in `CLAUDE.md`. Send each finding, unchanged, to its `owner`, all findings for one owner in one message. Continue the same agent instead of starting a new one when you can.
- A spec finding stops the build: `analyst` updates the spec, then the engineer approves the change.
- A disputed finding goes back to the agent that raised it once. If they still disagree, ask the engineer.
- After each step, add one line to `handoffs.md` in the change folder: stage, agent, status, finding numbers and result.

## Missing keys
Never ask for a key in chat and never read a `.env` file. Name what is missing, ask the engineer to run the setup command in a terminal, and wait until they say it is done.

## Build (repeat for each stage, in order)
8. **Implement**: run `developer` for this stage.
9. **Test**: run `npm run setup -- projects/<app> --check`. If it reports MISSING, ask for those settings as described above. Then run `tester`. On FAIL, pass the findings on, then run `projects/<app>/test.sh` yourself. Run `tester` again only if tests are missing or a finding came from its browser check. Then it repeats only those checks.
10. **Review**: run `reviewer` for this stage. On FAIL, pass the findings on, run `test.sh`, and `tester` too if the fix changed the UI. Then review again.
11. **Commit**: `$ARGUMENTS: <summary>`, adding `(<SUB-TASK-ID>)` if the stage has one, or `(stage N)` if there are several stages without sub-tasks. Update `handoffs.md` first so the commit includes it.

## Finish
12. **Run check**: start the app with `projects/<app>/start.sh` in the background, confirm it answers on its port, then stop only the process you started. On failure, treat it as a `developer` finding, then test and commit the fix.
13. **Archive**: use the `openspec-archive-change` skill so `openspec/specs/` matches the app. If it offers to sync the specs, sync them: the engineer already approved them. Check with `npx --no-install openspec validate --specs --no-interactive`, then commit with the same message format.
14. **Report**: run `reporter` (task: publish). The Jira comment is required. If the final tests fail, treat it as a `developer` finding. If the push fails, the ticket stays in progress: tell the engineer how to fix it and to run this command again. A missing PR does not hold the ticket back.
15. **Hand over**: tell the engineer the start command, the address, the test command, any setting still missing, and the ticket's status.

If a stage still fails after 3 fix rounds, stop and report. Never commit or push failing code.
