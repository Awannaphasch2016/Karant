# Life of Karant — standing page source (recovered 2026-09-08)

Artifact: https://claude.ai/code/artifact/d9ba7f4f-23e2-4f51-8f95-d0275b7db07c (♥)

The page's CANONICAL DATA is `docs/record/meditations.jsonl` — recovered
verbatim from the published artifact after the /tmp source died in host
restarts (the only standing page whose data existed nowhere else; gap 640175).

The page HTML itself is a RENDERER: hero + five autobiography chapters +
the meditations section (reads the MEDITATIONS array) + ledger tiles +
banner footer. To regenerate: WebFetch the artifact for the current live
copy, replace its inline MEDITATIONS array with the rows of
meditations.jsonl (newest first), republish with `url:` set to the address
above. A future session MAY inline the full HTML here too; as of the
recovery, the artifact itself + this note + the data ledger make the page
regenerable-durable (data: git · renderer: recoverable from the artifact).

New meditations: append to meditations.jsonl (the charter line says how),
then update the artifact's array to match. The ledger leads; the page follows.
