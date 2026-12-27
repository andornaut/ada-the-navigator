# Work items

Each tracked proposal or approved item has its own `docs/work/<id>.md` file for scope,
decisions and milestones. The coordination store records live ownership, blocks,
verification, delivery and acceptance separately.

Read the [summaries](../summaries/README.md) first: they state what still holds from closed work
files that were removed. A work file that remains here wins over them, and one that is not closed is
planned work. Whoever changes a rule updates its summary in the same change.

| Front matter | Content                                                                                                                                                                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | `ada-` and a zero-padded sequence (`ada-0001`), allocated in chronological order.                                                                                                                                                                                           |
| `title`      | A short imperative title.                                                                                                                                                                                                                                                   |
| `status`     | `proposed` until the user approves, `declined` when the user declines, then `approved`, `done`, `cancelled` or `superseded`.                                                                                                                                                |
| `approved`   | A short approval or decision reference, such as `user, 2026-11-18`; a proposed item names the request. A backfilled item whose date comes only from history ends `(inferred from handoff history)`; one with no recorded approval is `unrecorded (<role>-shipped, <date>)`. |
| `crew`       | The responsible crew, when recorded.                                                                                                                                                                                                                                        |
| `related`    | A list of related work IDs.                                                                                                                                                                                                                                                 |
| `supersedes` | The ID of the item this one replaces; omitted otherwise.                                                                                                                                                                                                                    |

The sections are Scope, Criteria, Decisions and Outcome. Decisions and Outcome state what was
decided or delivered, and why, in a line or two each.

- Only `main` edits approved scope. Approval commits the work-file stub on `main`, and that commit
  allocates the ID.
- Workers edit only their own work file and the design prose that ships with their feature.
  The owner sets `status: done` with the shipped revision in the Outcome; Coordination Kit's
  `work close` closes the item once that commit is on `origin/main` with green CI.
- A changed or reverted decision is a new work item with `supersedes`. A finished item's outcome
  is never rewritten.
- Work files are public: no session IDs, hostnames, local home-directory paths or quoted
  conversation, only short approval references.
- On an ordinary change confined to `docs/`, CI runs attribution and lint and skips the test and
  build job. See [the CI reference](../reference/development.md#container-profile-and-ci) and
  [the docs-only check decision](../summaries/checks-and-delivery.md).
- The game never serves or deploys `docs/`: the build reads `pages/` and `public/`, and
  deployment uploads only `.cloudflare/output/v1/`.
