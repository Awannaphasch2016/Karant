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
## Q1 — does a relay actually stand up? (OBSERVED — YES)

Path taken: **their own documented one**, `deploy/compose/README.md` §Quick start —
`cp .env.example .env`, replace every `CHANGE_ME`, `./run.sh start`. No `cargo
build`: the prebuilt image `ghcr.io/block/buzz:main` was pulled instead.

Repo at `b47b5a50127c080a74ed4de19a43534cd9a7b563` (2026-08-31 17:29 -0400).

```
$ docker pull ghcr.io/block/buzz:main
Status: Downloaded newer image for ghcr.io/block/buzz:main
PULL_EXIT=0
$ docker images
IMAGE                     ID             DISK USAGE   CONTENT SIZE
ghcr.io/block/buzz:main   689c9d3a581e        354MB         93.5MB
```

The only edits to `.env.example` were the `CHANGE_ME` values plus swapping
`buzz.example.com` for `localhost`. **Everything else was left at their
production defaults, including `BUZZ_REQUIRE_AUTH_TOKEN=true` and
`BUZZ_REQUIRE_RELAY_MEMBERSHIP=true`.** Three keypairs were generated with
`nostr-tools` (owner, a second identity, and the relay's own key).

```
$ ./run.sh config      # renders the merged compose config
CONFIG_EXIT=0
$ ./run.sh start
 Container buzz-prod-minio-1  Healthy
 Container buzz-prod-minio-init-1  Exited
 Container buzz-prod-postgres-1  Healthy
 Container buzz-prod-redis-1  Healthy
 Container buzz-prod-relay-1  Healthy
START_EXIT=0
```

```
$ curl -fsS -w '\nHTTP %{http_code}\n' http://127.0.0.1:3000/_liveness
ok
HTTP 200
$ ./run.sh status
NAME                   IMAGE                                      SERVICE    STATUS
buzz-prod-minio-1      minio/minio:RELEASE.2025-09-07T16-13-09Z   minio      Up (healthy)
buzz-prod-postgres-1   postgres:17-alpine                         postgres   Up (healthy)
buzz-prod-redis-1      redis:7-alpine                             redis      Up (healthy)
buzz-prod-relay-1      ghcr.io/block/buzz:main                    relay      Up (healthy)
```

NIP-11, verbatim:

```
$ curl -fsS -H 'Accept: application/nostr+json' http://127.0.0.1:3000/
{"name":"Buzz Relay","description":"Buzz — private team communication relay",
 "supported_nips":[1,2,10,11,16,17,23,25,29,33,38,42,50,56,43],
 "supported_extensions":["nip-er"],"software":"https://github.com/block/buzz",
 "version":"0.2.1",
 "limitation":{...,"auth_required":true,"restricted_writes":true,...},
 "self":"7794e4b857a2881507a9b03f8dc45034f2632b5cde3ee83b77c4d96f6c18f100"}
```

**Finding: yes, and in well under the 90-minute box** — four containers
(relay, Postgres, Redis, MinIO) plus a one-shot `minio-init`, from `git clone`
to `HTTP 200` on `/_liveness` in roughly twenty minutes, of which most was the
image pull. Nothing had to be built. `run.sh` refuses to start while any
`CHANGE_ME` remains, which is the reason it came up clean on the first attempt
rather than half-configured.

Costs worth recording: **`docker images` reports 354MB for the relay alone**,
and the whole stack took the workspace volume from 90% to 95% used (2.9G free →
1.6G free). A `cargo build` of this 32-crate workspace was never possible on
this machine — there is no Rust toolchain installed and no disk for a target
directory. **The prebuilt image is the only self-host path that fits here.**

---
