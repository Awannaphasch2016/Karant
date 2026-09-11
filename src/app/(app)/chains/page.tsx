/**
 * Chains — one request walked across several workflows.
 *
 * prompt/CHAINS.md §13. The reference this was drawn from is Claude Code's
 * background-task panel, and §13.1 records what transfers from it and what does
 * not. Three things did not, and they shape this page:
 *
 *   · NOTHING IN THAT PANEL WAITS FOR A HUMAN. Every row there is running or
 *     done. A chain's dominant state is blocked on a person — 27 stops across
 *     the ten lines — so that state is the loudest thing here, in its own
 *     section, above everything else.
 *   · LINES RUN IN SEQUENCE, NOT IN PARALLEL. So the interesting number is not
 *     "which is running" but HOW LONG HAS THIS BEEN STOPPED. A chain waiting
 *     three days must not read like one three minutes into a model call.
 *   · NO "CLEAR". `run_events` is an audit trail — 0046's whole justification —
 *     and nothing on this page may remove one.
 *
 * And the reference leads with TOKENS because that is what its own users are
 * billed in. Karant's ceilings are in USD — `spend_gate`, `runs.budget_usd`,
 * `orgs.monthly_usd_cap` — so money leads here and tokens are not shown at all
 * on a list. §13.1.
 */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getT, type Translate } from "@/lib/i18n/dictionary";
import { workflowLabelKey } from "@/lib/factory/v2-model";

export const dynamic = "force-dynamic";

/**
 * How many chains this page pulls.
 *
 * Named because it is a judgement. Blocked chains are NEVER truncated — hiding
 * one that is waiting on somebody is the single thing this page must not do,
 * which is the same rule `/agents` states about live runs.
 */
const CHAIN_FETCH_LIMIT = 60;
const FINISHED_SHOWN = 15;

/** From `run_chains.status`'s CHECK in 0065. An unlisted value renders RAW. */
const STATUS: Record<string, { labelKey: string; chip: string }> = {
  planning:  { labelKey: "chains.status.planning",  chip: "k-chip-quiet" },
  running:   { labelKey: "chains.status.running",   chip: "k-chip-verify" },
  blocked:   { labelKey: "chains.status.blocked",   chip: "k-chip-stale" },
  done:      { labelKey: "chains.status.done",      chip: "k-chip-ink" },
  failed:    { labelKey: "chains.status.failed",    chip: "k-chip-crit" },
  abandoned: { labelKey: "chains.status.abandoned", chip: "k-chip-crit" },
};

type ChainRow = {
  id: string;
  prompt: string;
  plan_lines: string[] | null;
  position: number;
  status: string;
  budget_usd: number;
  spend_usd: number;
  created_at: string;
  /** For the canonical URL. A chain the reader can see always has one. */
  orgs: { slug: string } | null;
};

export default async function ChainsPage() {
  const t = await getT();
  const supabase = await createClient();

  const { data: chains } = await supabase
    .from("run_chains")
    /* `orgs(slug)` so each row can link to its CANONICAL address. The list is
       cross-org — it shows every chain the reader can see — so the slug cannot
       come from a cookie or from whoami, which returns no slug at all. */
    .select("id, prompt, plan_lines, position, status, budget_usd, spend_usd, created_at, orgs(slug)")
    .order("created_at", { ascending: false })
    .limit(CHAIN_FETCH_LIMIT);

  const rows = (chains ?? []) as ChainRow[];

  /*
    WHEN DID EACH CHAIN LAST MOVE?

    NOT `runs.last_event_at` — measured 2026-08-19, Factory V2 never writes it,
    so for a chained run it is frozen at insert by 0001's `default now()` and any
    "idle since" built on it would say the same thing forever. `run_events` is
    the table this subsystem actually writes.

    One query for every chain's runs, and one for their events, rather than a
    query per row. A list page that issues N+1 gets slower exactly as somebody
    starts relying on it.
  */
  const chainIds = rows.map((c) => c.id);
  const lastMoved = new Map<string, string>();
  if (chainIds.length) {
    const { data: runs } = await supabase
      .from("runs").select("id, chain_id").in("chain_id", chainIds);
    const runToChain = new Map((runs ?? []).map((r) => [r.id as string, r.chain_id as string]));
    if (runToChain.size) {
      const { data: events } = await supabase
        .from("run_events")
        .select("run_id, ts")
        .in("run_id", [...runToChain.keys()])
        .order("ts", { ascending: false })
        .limit(500);
      for (const e of events ?? []) {
        const chainId = runToChain.get(e.run_id as string);
        if (!chainId) continue;
        const seen = lastMoved.get(chainId);
        if (!seen || (e.ts as string) > seen) lastMoved.set(chainId, e.ts as string);
      }
    }
  }

  const blocked = rows.filter((c) => c.status === "blocked");
  const live = rows.filter((c) => c.status === "running" || c.status === "planning");
  const finished = rows.filter((c) => !["blocked", "running", "planning"].includes(c.status));

  const { data: whoami } = await supabase.rpc("karant_whoami");
  const me = whoami?.[0];

  return (
    /* The same wrapper every other page uses. Without it the heading sits flush
       against the viewport edge and the page reads as a different product. */
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <header className="mb-6">
        <div
          className="k-mono text-[11px] tracking-wider uppercase"
          style={{ color: "var(--verify)" }}
        >
          {(me?.org_name as string) ?? t("chains.eyebrow")}
        </div>
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold mt-1">{t("chains.title")}</h1>
            <p className="k-muted text-sm mt-1 max-w-2xl">{t("chains.lede")}</p>
          </div>
          {/* Station 0. Nothing on this page starts a chain — that is a page of
              its own, because §4.6 gives it one human stop of its own. */}
          <div className="flex items-center gap-2 shrink-0">
            {/* The guide sits BESIDE the button it explains. A walkthrough
                nobody can find from the page it describes is a file, not help. */}
            <Link href="/chains/guide" className="k-btn-ghost px-3 py-2 text-sm">{t("chains.guideLink")}</Link>
            <Link href="/chains/new" className="k-btn px-4 py-2 text-sm">{t("chains.startNew")}</Link>
          </div>
        </div>
      </header>

      {/*
        BLOCKED FIRST, AND LOUDEST.

        §13.1: the reference panel has no vocabulary for "waiting for YOU", and
        an interface that renders a parked chain the same as a running one is the
        failure that section exists to prevent. It is a section rather than a
        chip because a person scanning this page is looking for exactly one
        thing: what needs them.
      */}
      <section className="mb-8">
        <h2 className="text-sm font-semibold mb-2">
          {t("chains.waitingHeading", { n: blocked.length })}
        </h2>
        {blocked.length === 0 ? (
          <div className="k-card p-6 text-center k-muted text-sm">{t("chains.noneWaiting")}</div>
        ) : (
          <div className="space-y-3">
            {blocked.map((c) => (
              <ChainCard key={c.id} chain={c} t={t} lastMoved={lastMoved.get(c.id)} loud />
            ))}
          </div>
        )}
      </section>

      <section className="mb-8">
        <h2 className="text-sm font-semibold mb-2">{t("chains.runningHeading")}</h2>
        {live.length === 0 ? (
          <div className="k-card p-6 text-center k-muted text-sm">{t("chains.noneRunning")}</div>
        ) : (
          <div className="space-y-3">
            {live.map((c) => (
              <ChainCard key={c.id} chain={c} t={t} lastMoved={lastMoved.get(c.id)} />
            ))}
          </div>
        )}
      </section>

      {finished.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold mb-2">{t("chains.finishedHeading")}</h2>
          <div className="space-y-3">
            {finished.slice(0, FINISHED_SHOWN).map((c) => (
              <ChainCard key={c.id} chain={c} t={t} lastMoved={lastMoved.get(c.id)} />
            ))}
          </div>
          {/*
            The cap is stated rather than silent. CLAUDE.md's rule for the
            runner applies to a list too: a truncation nobody mentions reads as
            "that is all of them".
          */}
          {finished.length > FINISHED_SHOWN && (
            <p className="k-muted text-xs mt-2">
              {t("chains.finishedTruncated", {
                shown: FINISHED_SHOWN, total: finished.length,
              })}
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function ChainCard({
  chain, t, lastMoved, loud,
}: {
  chain: ChainRow; t: Translate; lastMoved?: string; loud?: boolean;
}) {
  const status = STATUS[chain.status];
  const lines = chain.plan_lines ?? [];
  const spend = Number(chain.spend_usd ?? 0);
  const budget = Number(chain.budget_usd ?? 0);

  return (
    /*
      THE LOUD BORDER CARRIES A COLOUR, or it is not loud.

      This was `border-l-4` with no colour, which renders in the default border
      grey — so a chain waiting on somebody looked exactly like one that was
      running, which is the single failure §13.1 exists to prevent. Caught by
      looking at it.
    */
    <article
      className="k-card p-4"
      style={loud ? { borderLeftWidth: "4px", borderLeftColor: "var(--stale)" } : undefined}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            {/* An unlisted status prints RAW — a new value is a schema change,
                and inventing wording for it would hide that. */}
            <span className={`k-chip ${status?.chip ?? "k-chip-quiet"}`}>
              {status ? t(status.labelKey) : chain.status}
            </span>
            {/*
              HOW LONG IT HAS BEEN STOPPED, not merely that it is.
              §13.1 — three days at a gate must not read like three minutes into
              a model call.
            */}
            {/*
              "STOPPED" AND "LAST MOVED" ARE DIFFERENT FACTS.

              One label for both said `stopped 4m ago` about a chain that was
              running — it had not stopped, it had just moved. The distinction is
              the whole reason this chip exists: §13.1 asks how long something has
              been waiting on a PERSON, and a running chain is waiting on nobody.
            */}
            {lastMoved && (
              <span className="k-chip k-chip-quiet k-mono">
                {t(chain.status === "blocked" ? "chains.stoppedFor" : "chains.movedAt",
                   { since: sinceLabel(lastMoved, t) })}
              </span>
            )}
          </div>

          <p className="text-sm truncate mb-2">{chain.prompt}</p>

          {/* The plan, with the current line marked. Sequence, not parallelism. */}
          <div className="flex items-center gap-1.5 flex-wrap k-mono text-xs">
            {lines.map((line, i) => (
              <span key={`${line}-${i}`} className="flex items-center gap-1.5">
                {i > 0 && <span className="k-muted">→</span>}
                <span className={i === chain.position ? "font-semibold" : "k-muted"}>
                  {t(workflowLabelKey(line))}
                </span>
              </span>
            ))}
            {lines.length === 0 && <span className="k-muted">{t("chains.noPlan")}</span>}
          </div>
        </div>

        <div className="text-right shrink-0">
          {/* MONEY LEADS, not tokens. Every ceiling in this product is in USD. */}
          <div className="k-mono text-xs k-tabular">
            ${spend.toFixed(2)}
            <span className="k-muted"> / ${budget.toFixed(2)}</span>
          </div>
          {/*
            THE CANONICAL ADDRESS, with the org in it.

            `/chains/[chainId]` still resolves — it redirects here — but a list
            should hand out the real URL rather than one that bounces, or every
            link a person copies out of this page is the legacy shape.
          */}
          <Link
            href={chain.orgs?.slug
              ? `/factory/${chain.orgs.slug}/chains/${chain.id}`
              : `/chains/${chain.id}`}
            className="text-xs underline k-muted"
          >
            {t("chains.open")}
          </Link>
        </div>
      </div>
    </article>
  );
}

/**
 * How long ago, in words a person reads at a glance.
 *
 * Coarse on purpose. The question this answers is "has this been sitting?", and
 * a precise duration invites arithmetic where a glance was wanted.
 */
function sinceLabel(iso: string, t: Translate): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 60) return t("chains.since.minutes", { n: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 48) return t("chains.since.hours", { n: hours });
  return t("chains.since.days", { n: Math.floor(hours / 24) });
}
