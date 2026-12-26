---
name: deliver-story
description: Orchestrates a CVRA story from specification to published documentation.
disable-model-invocation: true
---
Story: $ARGUMENTS

You are the orchestrator. Follow docs/workflow.md and delegate each phase to its subagent; don't do the phase work yourself.
1. Read the story and check that its dependencies are done. Switch to its branch, or create it as described under Conventions in docs/workflow.md if it doesn't exist. Read specs/KEY/status.md if present and resume from there. If its PR is already merged, go straight to step 8.
2. spec-writer. STOP and ask the human to approve the spec.
3. architect. STOP and ask the human to approve the plan.
4. Run backend-dev and frontend-dev (in parallel when both have tasks). If either reports that the plan is wrong, return to step 3.
5. tester. On failure return to step 4 (max two attempts, then STOP and ask the human).
6. Commit locally. Push the branch and open the PR as described under Conventions and Git in docs/workflow.md, then run reviewer. On findings return to step 4 (max two attempts, then STOP and ask the human).
7. doc-writer in draft mode. Set status.md to "ready to publish", commit it with docs.md, and push the same way as in step 6. STOP and ask the human to merge.
8. When run again after the merge, doc-writer in publish mode. Record completion only in Jira; don't change or commit repository files.
Update specs/KEY/status.md after every phase up to step 7. If a subagent can't update Jira, do it yourself.
