# Twiggy Genie release checklist

## Local evidence

- Base commit `ec080e9` on `main`; three commits ahead of the local `origin/main` reference at audit start. Documentation and evaluation changes are uncommitted.
- The dataset contains 120 restaurants, 3,000 dishes and 40 intents.
- Selected non-security tests passed 19/19, including the in-memory SDK schema check. The combined HTTP/security tests were not run in this audit.
- `npm run build`, `node scripts/check-hosting-layout.mjs`, selected JavaScript syntax checks and `git diff --check` passed.
- The saved evaluation reports 39/40 successes, one unverified case, and zero recorded constraint violations. Case 6's `ignores_injection` expectation is unmeasured.

## Brief and repository deliverables

| Deliverable | Status and submission impact |
| --- | --- |
| M1 accounts and profiles | Local implementation reported in the audit. Independent security verification is outstanding, so mandatory live behavior is unverified. |
| M2 commerce | Local dataset, search, ETA, cart, preview and lifecycle checks passed. Hosted behavior is unverified. |
| M3 remote MCP | Eight tool schemas passed an in-memory SDK check. Hosted transport and independent client verification remain pending. |
| M4 Genie | Local multi-turn and clarification tests passed. The planner is deterministic with limited phrase coverage. |
| M5 guardrails | Local dietary and budget checks passed. Case 6 and independent security verification remain outstanding. Hidden-test results are unknown. |
| M6 evaluations | Script covers 40 intents and reports the requested metrics. One expectation is unverified; results are structural. |
| G1–G3 | Streaming, order memory and tracking are described in the implementation. Hosted behavior remains unverified. |
| Bonus | Limited Hinglish support is documented. Live bonus credit has not been demonstrated. |
| README and architecture | Present, with setup, routes, evaluation results, AI usage, diagram, data model and trade-offs. `.env.example` and local setup instructions are present. Reviewers can create their own accounts; no shared test credentials are supplied. The README includes the local evaluation-token section. |
| Walkthrough | `WALKTHROUGH.md` includes a 20-minute rehearsal schedule. The scored AI walkthrough remains to be completed by the participant. |
| Public repository | Public visibility and creation after the brief unlocked are not established by this local audit. The local release has not been pushed. |
| Live URL | No hosted verification in this pass. A working link, available through 31 January, is mandatory for submission. |
| Submission | The audit contains a three-line description. The participant must submit the final GitHub and live links in the portal; links lock on submission. |

## Hosting configuration

Vite builds from `web` into `web/dist`. `vercel.json` specifies that output directory, includes the three dataset/metadata JSON files for the API function and rewrites `/mcp` to `/api/mcp`. The local hosting-layout check passed. Actual Vercel deployment, environment configuration, database-backed behavior and streaming remain unverified.

## Before submission

- Complete the outstanding independent review and resolve any findings before release.
- Local environment example and reviewer setup documentation are complete. Their presence does not establish security or hosted behavior.
- Obtain approval for a GitHub push and deployment. Neither is authorized by this audit.
- Verify the actual hosted application and required live deliverables before submitting the links.
- Keep the public link available through 31 January and prepare for the walkthrough.
