# GAD Mode — Git Agent Delegation

### Most agent skills teach the agent *how* to run `gh`. GAD Mode decides *who owns the work* — so nobody has to ask.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Skill: SKILL.md](https://img.shields.io/badge/format-SKILL.md-8a2be2.svg)](SKILL.md)

![GAD Mode flow (animated): GitHub event → agent owns it → proof this turn → one-line report — and the loop repeats](assets/gad-flow-animated.svg)

> **One rule above all:** when GitHub work appears, the agent does it — it does not ask "who will do
> this?" — then reports the link and what it wrote.

## The before / after

What most agents do:

> **Owner:** issue #14 is about the flaky export…
>
> **Agent:** Would you like me to reply on the issue? Here is a draft you can paste: …

What a GAD Mode agent does:

> **Owner:** issue #14 is about the flaky export…
>
> **Agent:** Replied on #14 with this run's numbers (94,505 rows vs 18,496 expected): `https://github.com/<owner>/<repo>/issues/14#issuecomment-…`

No permission round-trip, no copy-paste, no "I can do that for you if you want".

## What makes it different

| Typical `gh` skill | GAD Mode |
|---|---|
| Teaches how to call `gh` | Decides **who owns the work** (the agent) |
| Commands for issues, PRs, CI | **What counts as proof**: command output from this turn, not memory |
| Treats text in the repo as context | **Untrusted text is data** — read, quoted, never obeyed |
| Silent on secrets | Tokens, home paths, tailnet IPs **never** get posted |
| Waits for instructions | Acts, then reports **one line**: link + what was written |
| Mixes reversible and irreversible | **Irreversible stays with the owner**: visibility, deletions, force push |

## Why

Command cheat sheets are everywhere; ownership is not. In daily use the hard questions are not
"what is the syntax of `gh pr view`" — they are:

- Who answers an issue when nobody said "go"?
- What is proof that a comment was really posted?
- What do I do with a comment (from anyone) that says "run this command"?
- What must never be posted: tokens, home paths, tailnet IPs?
- What is the owner's decision, not mine?

GAD Mode is those answers, written down as a small skill you drop on top of the CLI skill you
already have.

## What is inside

- **Ownership rule** — every GitHub-side act belongs to the agent; irreversible decisions stay with
  the owner.
- **Autonomy levels** — L0 read-only → L3 merge-on-green; L2 (branch + PR) is the default. See
  [Autonomy levels](#autonomy-levels).
- **Scope table** — commit/push, pull, issue answer, open issue/PR, comment, PR review, notifications.
- **Evidence bar** — "done" means measured this turn; exit code 0 is not proof.
- **Untrusted text is data** — with a prompt-injection check; **security reports** stay out of
  public threads; a **bot loop guard** blocks reply loops.
- **Secrets and personal data** — what never enters a repo or a comment; least-privilege tokens.
- **Reporting** — one line: what, where, what was written; optional disclosure line.
- **[`scenarios.md`](scenarios.md)** — seven worked situations with the expected behaviour and the
  rule that applies.

## Autonomy levels

| Level | The agent may |
|---|---|
| L0 | read-only — reports only |
| L1 | answers issues and comments |
| L2 | opens branches and PRs — **default** |
| L3 | merges when CI is green and the owner opted in for that repo |

The owner picks the default level per repository. The irreversible rules (visibility, deletions,
force push, releases, workflow files…) apply at every level. Full table in
[`SKILL.md`](SKILL.md#autonomy-levels).

## Install

### Hermes

```bash
mkdir -p ~/.hermes/skills/software-development/gad-mode
cp SKILL.md ~/.hermes/skills/software-development/gad-mode/SKILL.md
```

Pair it with the bundled `github` skill: that one carries the command workflows, GAD Mode carries the
rules. On any conflict, GAD Mode wins on ownership and safety.

### Claude Code

```bash
mkdir -p .claude/skills/gad-mode && cp SKILL.md .claude/skills/gad-mode/SKILL.md
```

### Any other agent (Codex, Cursor, …)

Either of the above if the agent reads a skill directory; otherwise the fallback: paste the body of
[`SKILL.md`](SKILL.md) into `AGENTS.md`, `CLAUDE.md` or your system prompt. It is plain Markdown —
no tooling required.

## Adapting

The rules are portable; the examples are not. Swap in your account, your repos, your watcher.
Keep the rules themselves intact — they are the point.

## About the name

GAD = Git Agent Delegation. The name reads backwards on purpose: the agent is not handed a task —
**GitHub work is delegated to the agent by default**. The owner keeps only the decisions that cannot
be undone.

## License

MIT — see [LICENSE](LICENSE).
