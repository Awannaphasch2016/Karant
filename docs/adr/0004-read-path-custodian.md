# The read path is the custodian of transitions

Three consecutive scenario tests found the same region at different layers:
states were richly defined, but the *changes between states* — entrance,
unblocking, phase wake-up, rule violations — had no owner. The obvious
answers were all push machinery (webhooks, a rules engine, an event bridge)
that doesn't exist yet and shouldn't be built ahead of #46.

Decided 2026-08-12: **in the current pull-based world, every read of the
work graph is the custodian.** Reads validate shape before any interaction
(explicit total state, stale edges, unknown verbs, timeline-checked verb
authorship); derived verdicts replace stored entrance states (triage-as-
action, A1); violations surface in read output and repairs route through the
confirm gate. The preconditions that make this work: state is always
explicit (absence is a detectable violation, never a meaning — A2), and
reads happen daily because frontier and intake are the daily tools.

Consequences: detection latency equals time-to-next-read — acceptable while
the team pulls daily, and the honest measure of when it stops being
acceptable is a migration-trigger-shaped condition: when read-latency
detection misses something that costs real coordination, that is the signal
to build the push custodian (#46's bridge), not a reason to have built it
early. Asana's native Rules engine is the buy-side alternative on the
substrates comparison; GitHub Actions is the substrate-native middle step if
rules ever need to run unattended before #46.
