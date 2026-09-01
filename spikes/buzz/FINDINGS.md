# Buzz spike — FINDINGS

Run started 2026-08-31 by an agent, on branch `spike/buzz`, in
`.claude/worktrees/buzz-spike`. Nothing here is production code.

**Every block below is marked OBSERVED or EXPECTED. OBSERVED means a command was
run and its output is quoted verbatim. EXPECTED means it was inferred and has
not been run.**

## Environment (OBSERVED)

```
$ df -h /workspaces
/dev/loop4       32G   27G  3.0G  90% /workspaces
$ docker version | head -3
Client:  Version: 29.3.0-1
Server:  Engine:  Version: 29.3.0-1
$ which cargo rustc just
(nothing — no Rust toolchain, no `just` on this machine)
```

Docker Root Dir is `/var/lib/docker`, on the same 90%-full `/dev/loop4`. So a
`cargo build` of a 32-crate Rust workspace was never an option here; the spike
had to run from prebuilt images.

## Buzz repo (OBSERVED)

```
$ git clone --depth 1 https://github.com/block/buzz.git buzz
Cloning into 'buzz'... done.
$ du -sh buzz
135M	buzz
```

Cloned at `spikes/buzz/buzz`, gitignored — not committed.

---
