# Sandbox recon — Act-0 twin runs (2026-09-07)

Standing SANDBOX capability for dropping an external client's codebase into an
isolated env, running end-to-end with fixtures, tearing down. Criteria: no repo
clutter · portable across substrates · replicable per client · works today in a
Codespace · network-controllable (block-all-except-allowlist).

## 1 · Local probes — what THIS Codespace actually permits

All run 2026-09-07 (UTC) on this box: GitHub Codespaces, devcontainers
`universal` image 5.1.5, Ubuntu 24.04.4 "(containerized)", kernel
`6.8.0-1052-azure`, 2 vCPU, 7.8 GiB RAM.

| Probe | Result (verbatim where short) |
|---|---|
| `docker version` | Client + Server **29.3.0-1**, containerd 2.2.1 — full dockerd-in-Codespace (`dockerd --dns 168.63.129.16`, overlayfs, cgroup v2) |
| `docker run --rm hello-world` | **Works** — pulled from Docker Hub and printed "Hello from Docker!" |
| `docker compose version` | **v2.40.3** (plugin) · `docker-compose` binary also at `/usr/local/bin/docker-compose` |
| podman / bwrap / nsjail / systemd-nspawn / firejail | **NOT FOUND** (all five) |
| `unshare --user --map-root-user --net true` | **OK** — user+net namespaces available without root |
| `/dev/kvm` | exists, `crw-rw---- root:109` — group-gated; microVMs (Firecracker) not usable without joining group 109 (untested) |
| `docker run --network none` → `wget example.com` | **blocked** (`bad address`, exit 1) — no-network containers work |
| `docker network create --internal` → wget | **blocked** (exit 1) — internal networks cut egress, the allowlist primitive |
| Default-bridge container → `https://example.com` | **open** (`egress-443-OK`) |
| Container → `pooler.supabase.com:5432` | **OPEN** (`52.77.146.31:5432 open`) |
| HOST → 52.77.146.31:5432 / :6543 | **OPEN tonight** — contradicts the earlier-tonight observation of blocked 5432/6543; that block was transient or destination-specific, not a standing Codespaces policy. Re-probe before relying either way |
| `docker run --memory 256m` | **honoured** (`memory.max` = 268435456) — cgroup limits work |
| Resources | **`/` at 94 % (2.1 G free)**; `/tmp` (44 G disk) has 35 G free; 1.7 G RAM available. The Playwright-chromium SIGKILL (137) earlier tonight is consistent with OOM or disk pressure on `/` — no dmesg access to confirm. Put images/caches on the `/tmp` disk and `--memory`-cap twin runs |
| `sudo iptables -L` | **works** (policy ACCEPT) — root iptables available if ever needed |

**Verdict: Docker + compose is fully live here, including the two network
primitives the twin-run needs (`network_mode: none`, `internal: true`).
Nothing else (podman/nsjail/bwrap/nspawn) exists on the box. The binding
constraint is not capability but headroom: 2 vCPU / ~1.7 G free RAM / 2.1 G
free on `/`.**

## 2 · Container-grade stack (works today)

- **docker-compose as the twin-run template.** One `compose.yaml` per client
  twin: the client app service + fixture/mock services on an
  `internal: true` network; only the mock containers are reachable, so
  "block all except allowlist" is the network topology itself, no proxy
  needed for the simple case (probe above: internal network egress blocked).
- **devcontainer.json as the replication format.** Already the substrate's
  native format (this repo carries a grant-only one,
  `/workspaces/karant/.devcontainer/devcontainer.json`); a per-client twin
  can ship its own under the client-twin repo, not ours — criterion 1 (no
  clutter) is satisfied by keeping templates in a separate `karant-twins`
  repo or generated per run.
- **Testcontainers (Node)** for programmatic per-test envs from the harness.
  (Currency check in §4 sources.)

## 3 · MicroVM / hosted-sandbox services, as of 2026-09

Web research 2026-09-07 (agent-run). Cold-start figures are **vendor claims,
unbenchmarked**. The notable 2025→2026 shift: egress allowlists went from
"nobody at SDK level" to standard — Modal, E2B, Daytona, Cloudflare and
Vercel all ship block-all-plus-allowlist now.

| Service | Isolation | Pricing (published) | Egress allowlist | Template/persist | Node SDK |
|---|---|---|---|---|---|
| **E2B** | Firecracker microVM (self-hostable) | Free hobby + $100 one-time credit; Pro $150/mo; $0.000014/vCPU/s ([pricing](https://e2b.dev/pricing)) | **Yes, strong**: `allowInternetAccess:false`, `allowOut`/`denyOut` by IP/CIDR/domain, runtime `updateNetwork()` ([docs](https://docs.e2b.dev/sandbox/internet-access)) | Custom templates; pause/resume (GA status unverified) | JS/TS first-class |
| **Modal** | gVisor | $0 + compute w/ $30/mo credits; Team $250/mo ([docs](https://modal.com/docs/guide/sandbox-networking)) | **Yes**: `block_network`, CIDR (any proto) + domain (TLS/443) allowlists | Images as templates; filesystem AND memory snapshots | Python primary; TS SDK newer/narrower |
| **Daytona** | Containers + VM sandboxes | $0.0504/vCPU/hr; $200 free credits ([pricing](https://www.daytona.io/pricing)) | **Yes**: `networkBlockAll`, CIDR allowlist (**max 5**), domain list via iptables; secrets proxy ([firewall](https://www.daytona.io/dotfiles/sandbox-firewall)) | Snapshots are the template mechanism | TS + Python |
| **Fly Machines / Sprites.dev** | Firecracker | Per-second; ~$2/mo smallest; no real free tier ([pricing](https://fly.io/docs/about/pricing/)) | **Partial — laggard**: port/protocol policies only, no domain/CIDR allowlist; restart to change ([net policies](https://fly.io/docs/machines/guides-examples/network-policies/)) | Docker images; volumes; Sprites (2026-01) adds 100GB NVMe, idle-to-zero | REST API, thin clients |
| **Cloudflare Sandboxes** (Containers + DO) | Containers | Workers Paid $5/mo + per-use ([pricing](https://developers.cloudflare.com/containers/pricing/)) | **Yes, recent**: Outbound Workers — allow/deny, TLS interception, credential injection, changeable on a RUNNING sandbox ([changelog](https://developers.cloudflare.com/changelog/product/containers/)) | Custom images; DO-lifetime state; no memory snapshot | TS-native |
| **Anthropic** code-exec / Managed Agents | Container (undisclosed) | 1,550 free container-hrs/org/mo, then $0.05/hr ([docs](https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool)) | **No network at all** (managed); real egress policy = **self-hosted sandboxes** on E2B/Modal/Daytona/Fly/CF/Vercel etc. ([self-hosted](https://platform.claude.com/docs/en/managed-agents/self-hosted-sandboxes)); Agent SDK `SandboxSettings` has local allowlists | Container reuse by id, 30-day, checkpoint/restore; no user templates | Python, TS (Node 22+), Go |
| **Vercel Sandbox** | Firecracker on bare-metal EC2; supports **nested Docker** ([docs](https://vercel.com/docs/vercel-sandbox)) | $0.128/active-CPU-hr; Hobby free allowance | **Yes**: egress firewall on all plans incl. Hobby ([changelog](https://vercel.com/changelog/full-sandbox-egress-firewall-now-available-on-hobby-plan)); domain-vs-CIDR depth unverified | Persistent by default, snapshots, custom OCI images, Drives (beta) | `@vercel/sandbox` TS first-class |
| Morph / Runloop / Blaxel / AWS AgentCore | microVMs (various) | Various; lighter verification | Unverified | Morph: <250ms full-VM branch/restore incl. memory ([site](https://cloud.morph.so/web/)) | varies |

## 4 · Mock / service-virtualization layer

Web research 2026-09-07 (agent-run; URLs are the claims' sources).

- **WireMock 3.13.1** (3.x maintenance, 4.0 beta — [wiremock.io](https://www.wiremock.io/post/wiremock-3-13-1-released)).
  `wiremock/wiremock` Docker image auto-loads a mounted `mappings/` dir —
  **one JSON file per stub**, which is the natural per-client replication
  format; proxy-record mode builds the stub corpus from one real interaction
  ([record-playback](https://wiremock.org/docs/record-playback/)). HTTPS with
  a custom keystore lets one container impersonate several hosts.
- **Mockoon CLI 9.8.0** ([npm](https://www.npmjs.com/package/@mockoon/cli)),
  official `mockoon/cli` image; whole mock is one environment JSON —
  coarser than WireMock, recording lives in the desktop app.
- **mitmproxy** — inspection, not a firewall: `--allow-hosts` intercepts,
  but ignored hosts still egress ([modes](https://docs.mitmproxy.org/stable/concepts/modes/),
  [discussion #6879](https://github.com/mitmproxy/mitmproxy/discussions/6879));
  block-by-default needs an addon, and HTTPS needs its CA in the client
  trust store. Right tool for the **recording** pass, not enforcement.
- **nock is disqualified** for twin runs: in-process monkey-patching means
  loading mock code into the client's process (a code/loader change), and it
  misses native `fetch`/undici ([nock#2397](https://github.com/nock/nock/issues/2397)).
  Network-level interception sees every socket regardless of library.
- **Anthropic `sandbox-runtime` (`srt`)** is real and open source
  ([anthropic-experimental/sandbox-runtime](https://github.com/anthropic-experimental/sandbox-runtime),
  [npm](https://www.npmjs.com/package/@anthropic-ai/sandbox-runtime)):
  OS-level process sandboxing with HTTP+SOCKS5 proxies enforcing domain
  allow/deny lists. Sandboxes a *process*, not a compose stack —
  complementary: it is the candidate for sandboxing the **SEAT** (#137's
  isolation gauge), while compose sandboxes the client code.
- **Testcontainers for Node** is current (`@testcontainers/postgresql`
  12.1.0, ~Aug 2026 — [npm](https://www.npmjs.com/package/@testcontainers/postgresql));
  includes a compose module. Overkill if the twin is "compose up once and
  drive it"; adopt later for per-test orchestration.

**Cheapest "block all except allowlist" (researched verdict, matches the
local probe):** compose **`internal: true`** network + **DNS-aliased mock
containers** (`networks: {internal: {aliases: [api.stripe.com]}}`) + a local
CA mounted via **`NODE_EXTRA_CA_CERTS`** (env var, not a code change).
~15 lines of YAML, no privileged caps; the allowlist is literally the set of
hostnames aliased onto the network, and everything else fails closed by
absence of a route — kernel-enforced, probed locally in §1. Proxy gateways
(squid/tinyproxy) depend on the client honouring `HTTP(S)_PROXY`, which
unmodified Node code often doesn't; iptables sidecars (NET_ADMIN) are the
fallback for raw-IP or non-HTTP egress
([compose networks ref](https://docs.docker.com/reference/compose-file/networks/),
[egress patterns](https://fruty.io/2021/02/15/how-to-restrict-outbound-traffic-on-a-docker-infrastructure/),
[stripe-mock TLS catch](https://github.com/stripe/stripe-python/issues/615)).

## 5 · Recommendation table — the cascade

| Slot | Choice | Evidence |
|---|---|---|
| **(a) Works TODAY in a Codespace** | **docker compose twin**: client app + WireMock on an `internal: true` network, DNS aliases for the real hostnames, `NODE_EXTRA_CA_CERTS` for HTTPS mocks, `--memory` caps, images/caches on the `/tmp` disk | §1 probes: dockerd 29.3.0 + compose v2.40.3 live; `internal` network egress **blocked** (probed, exit 1); `--memory 256m` honoured; `/` has only 2.1 G free while `/tmp` has 35 G |
| **(b) Portable / production binding post-migration** | **E2B or Modal** as the hosted twin substrate — both have TS SDKs, templates, and real block-all+allowlist egress. **Vercel Sandbox** is the strongest "compose survives the move" candidate: Firecracker with **nested Docker** support, so the compose twin runs unchanged inside it. Fly Machines is out (port-level policy only) | §3 table rows + source links. Anthropic's own self-hosted-sandbox doc lists E2B/Modal/Daytona/CF/Vercel as supported execution substrates, which keeps the Managed-Agents door open |
| **(c) Replication format** | **Per-client twin repo** (or generated bundle), NOT files in karant: `compose.yaml` + `devcontainer.json` + WireMock `mappings/` (one JSON per stub, recorded once via WireMock proxy mode or mitmproxy). Stamp = clone + `docker compose up` | Criterion 1 (no clutter) met by construction; WireMock per-stub files are version-controllable and diffable ([record-playback](https://wiremock.org/docs/record-playback/)); devcontainer.json is the current substrate's native format and travels to any Docker host |
| **#137 isolation gauge (sandboxed SEAT)** | The compose/internal-network twin sandboxes the CLIENT CODE only. For the seat itself, **Anthropic `sandbox-runtime` (srt)** — OS-level process sandbox with domain allow/deny proxies, no container needed — is the candidate, and it composes with (a): srt wraps the seat, compose cages the client code | [anthropic-experimental/sandbox-runtime](https://github.com/anthropic-experimental/sandbox-runtime); `unshare --user --net` probed OK in §1, so its namespace-based approach is viable on this box |

Sequencing: (a) is buildable now with zero new dependencies beyond two Docker
images (wiremock/wiremock, the client's own base image). (b) is a decision to
record, not to make — re-run the pricing/egress rows when migration is actually
scheduled; the vendor claims above are dated today and this market moved fast
in one year. (c) should be proven by stamping ONE real twin (the Act-0
candidate) before any template generalisation.

## Summary

1. Local verdict: Docker 29.3.0 + compose v2.40.3 fully work in this Codespace — hello-world ran, `internal` networks block egress (probed), `--memory` caps hold.
2. Nothing else is on the box: podman, bwrap, nsjail, systemd-nspawn, firejail all absent; `unshare --user --net` works; `/dev/kvm` exists but is group-gated.
3. Tonight's "5432/6543 blocked" did NOT reproduce — host AND container reached the Supabase pooler IP on both ports at probe time; treat the earlier block as transient.
4. The Playwright SIGKILL (137) is best explained by headroom, not policy: `/` is 94 % full (2.1 G free) and ~1.7 G RAM available; use the 35 G `/tmp` disk and memory caps.
5. Works-today binding: compose twin on an `internal: true` network with DNS-aliased WireMock mocks + `NODE_EXTRA_CA_CERTS` — allowlist by network topology, fail-closed, no proxy, no privileges.
6. Hosted market 2026: E2B, Modal, Daytona, Cloudflare and Vercel all ship block-all+allowlist egress now; Fly lags (port-level only); Anthropic's managed container has no network and delegates egress policy to self-hosted sandboxes on those same providers.
7. Replication format: per-client twin repo of compose.yaml + devcontainer.json + WireMock per-stub `mappings/` — nothing lands in the karant repo.
8. #137 seat isolation: Anthropic's open-source `sandbox-runtime` (srt) sandboxes the seat process with domain allowlists and composes with the client-code cage; namespaces it needs were probed working here.

⚠ AI draft · probes run locally where stated · not reviewed
