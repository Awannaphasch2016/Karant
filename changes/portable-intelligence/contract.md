# Change `portable-intelligence` — contract

Marked 2026-08-31 at Anak's word: *"just mark it, put it in a worktree, so maybe
we can work on that later on."* Nothing is being built yet. This exists so the
goal is stated correctly before anyone works on it, because **the goal was
misstated twice today and the misstatement pointed at the wrong solution.**

Branch: `change/portable-intelligence` · worktree:
`.claude/worktrees/portable-intelligence`

## 1 · Intent

### What this is NOT

It is not "keep the machine running". That was the shape of the first ask and it
is a dead end on its own terms — the idle ceiling is four hours and cannot be
disabled, and the clock resets on terminal output, so the machine stays alive
exactly while work happens and starts dying the moment it stops. Report `IN-1`.

It is also not "run agents in the cloud". Cloud sessions exist and are verified
to survive the machine being off. **They are not the goal because they are not
as smart.**

### What it IS, in his words

> "The goal is to be a type of environment infrastructure that would allow me to
> work from the phone **with the same level of intelligence** as I work with the
> Claude harness locally, but just make it less dependent on one main session
> that's supposed to be run on a machine."

> "The car is the Claude session plus the harness I put on top. That's where most
> of the intelligence comes from — should come from."

**Done means: he can lift the whole thing and work from anywhere, at the same
level of intelligence as if the main driver were the local session with his
harness on it.**

## 2 · The concept this Change exists to protect — LOCAL INTELLIGENCE LIFT

His name, his observation. Working locally is not merely convenient; it is
**smarter**, and the reasons are specific:

- skills can be modified in place, so the harness changes at the speed of the work
- cloud and workflow agents are already available as commands
- the harness itself supplies a lift: not having to assemble a model, a prompt
  and a set of skills by hand is a form of intelligence you get for free
- iteration is fast enough that the harness co-evolves with the task

**The lift is a property of the tooling environment, not of the model.** So a
remote environment that runs the same model and lacks the environment is a
downgrade even when it is more available. That is the trap this Change exists to
avoid, and it is why "run it in the cloud" is not the answer to "work from the
phone".

## 3 · The two things that actually do not travel

Measured 2026-08-31, report `HR-2`. Everything else — the rules, the skills, the
shared language, the records, the scripts, the programs — is in git and arrives
on any machine that clones the repository.

1. **The registration** that makes the automatic programs run. It lives in a
   personal file deliberately excluded from sharing, so on another machine the
   program is present, correct, and never runs.
2. **The session and agent history.** Transcripts live outside the repository
   entirely and are per-session. Nothing groups a set of agents' work by the
   Change it belonged to — separately captured, and reached from two directions
   in one afternoon.

**Fixing those two is most of this Change.** They are also the reason the
codespace question and the "where is agent work history stored" question have
the same root: the harness has state that lives on one machine and nowhere else.

## 4 · Admission criteria — what would make this done

Falsifiable, and none of them is met today:

| criterion | evidence it would take |
|---|---|
| the harness runs identically on a machine that is not this one | the same suites green on a fresh clone, with the automatic programs firing |
| work continues while every machine he owns is off | a scheduled run that completed with the codespace stopped, and its output |
| he can steer it from a phone | one real instruction sent from the phone that changed what an agent did |
| a session's history survives its machine | an agent's work readable after the machine that produced it is gone |
| the lift is not lost | a named comparison: something done remotely that needed the local environment's speed of change, and did not suffer |

The last one is the hard one and the easy one to skip. **Without it this Change
can be declared done while having made the work worse.**

## 5 · Landing decision

None yet. Marked, not started. It must not start before the demonstration of
2026-09-03, because parts of it touch the surface being shown.

## 6 · Continuation clause

**Read first, in this order:** report `IN` items 1 and 2 (why the machine is the
wrong lever, and what was verified about scheduled work); report `HR` item 2
(the two things that do not travel).

**The live external option — read before designing anything.** Buzz
(`github.com/block/buzz`, Block, Apache-2.0) has a document,
`VISION_REMOTE_AGENTS.md`, that describes this Change's goal almost exactly and
in more depth than either of us had reached — *"an engineer starts a refactor at
6pm and closes the laptop; the agent doesn't notice, it was never on the
laptop."* Its axiom is that after deploy the desktop retains **no substrate
control channel**: everything flows through the relay, the agent bounds its own
lifetime, and the body is disposable while the identity and history are not.

Whether that is built or aspirational is the first question anyone continuing
this must answer — it is a `VISION_` file, and the repository does contain
`buzz-backend-kubernetes` and `buzz-conformance` crates, which is evidence but
not proof.

**Do not re-derive the goal from the phrase "long-running session".** That phrase
produced the wrong answer twice.
