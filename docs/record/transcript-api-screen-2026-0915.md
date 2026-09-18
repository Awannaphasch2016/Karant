# Screen: YouTube transcript API — the video-in source adapter — 2026-09-15

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

Sponsor ruled 2026-09-15: video-in via a transcript API with NO Google identity
in the loop (not NotebookLM's cookie path). Capability: URL -> clean text into
the corpus, behind the source-adapter seam (#153), swappable.

## Candidates

| service | free tier | paid | key? | note |
|---|---|---|---|---|
| **Supadata** | 100 credits/mo (1 transcript = 1) | $17/3k, $47/30k | yes | the vendor whose own comparison ranks itself; real free tier, keyed — scoped credential in Doppler, revocable = fits Falsifiable/swappable |
| TranscriptAPI | 100 credits | $5/mo, ~$1.50/1k annual | yes | cheapest paid; also does search/channels/playlists |
| youtube-transcript.ai | no-key .txt endpoint | rate-limited | no | TESTED on our target video (_LCeJZFIsd4): **404** — endpoint shape guessed wrong or video not covered; "personal/low-volume, not bulk-ingest" per their own terms, so NOT product infra |
| youtube-transcript-api (OSS) | free | — | no | the incumbent; **cloud IPs blocked** (measured on this box 09-15), needs residential proxies to work server-side = not free in practice |

## Screen verdict

**Supadata** for the trial: real 100/mo free tier, a KEY (so the credential
lives in Doppler and revokes cleanly — the swappable seam), and covers the
capability without a Google account. TranscriptAPI is the cheaper substitute
behind the same adapter if volume grows. The no-key endpoints are for a person
at a keyboard, not ingestion (the same verdict the NotebookLM recon reached
about unofficial clients).

## Trial (next, needs a free signup for the key)

1. Supadata free key -> Doppler `ops/dev` `SUPADATA_API_KEY`.
2. Pull _LCeJZFIsd4 transcript; ask 3 questions whose answers we already know
   from the software-factory recon (a manipulation check: does the transcript
   contain what the article claimed the video said?).
3. Row to capability-trials.jsonl.

Sources: supadata.ai/blog/best-youtube-transcript-api ·
transcriptapi.com/blog/best-youtube-transcript-apis-compared ·
youtube-transcript.ai/youtube-transcript-api (404 on our video, tested)
