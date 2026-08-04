/**
 * Infrastructure detail that should not enter a shared corpus.
 *
 * ---------------------------------------------------------------------------
 * EVERY PATTERN HERE WAS MEASURED, AND THE OBVIOUS ONE WAS WRONG
 * ---------------------------------------------------------------------------
 *
 * S6: *"Infrastructure secrets are detected **before** upload — production IPs,
 * DB host:port, credential paths, live share links."*
 *
 * Written naively, the IP rule is the worst check in this file. Scanning the
 * corpus for IPv4 with a standard regex returned **122 distinct "addresses"**,
 * and the most frequent were:
 *
 *     72x  6.3.3.2      59x  6.3.3.1      59x  6.3.3.7      37x  6.3.3.6
 *
 * Those are SECTION NUMBERS. Thai requirement documents number clauses
 * `6.3.3.2` and a dotted-quad regex cannot tell that from an address. A check
 * that fires 122 times on one corpus, almost all wrongly, does not protect
 * anybody — it teaches whoever sees it to click through.
 *
 * What the same scan found that IS real:
 *
 *     10.10.1.58, 10.10.1.254                       internal hosts, 2 files
 *     https://1drv.ms/b/c/F677E891E61BF585/EXUG…    11 links, 51+ times, 1 file
 *
 * The OneDrive links are the serious find: each carries an access token, so
 * anyone holding the string can open the file. `/etc/apt` and `/etc/os-release`
 * also matched a first draft of the credential rule and are harmless, so that
 * rule was narrowed to paths that actually carry secrets.
 */

export type SecretKind = "ip" | "db" | "credential" | "share_link";

export type SecretFinding = {
  kind: SecretKind;
  /** The matched text, truncated — enough to locate, never the whole token. */
  sample: string;
  count: number;
  /** What a person should do about it, in one sentence. */
  advice: string;
};

/**
 * An address rather than a clause number.
 *
 * Requires TWO octets of 10 or more, which every real address in this corpus
 * satisfies (`10.10.1.58`) and no section number does (`6.3.3.2`). It is a
 * heuristic and it is stated as one: an address like `1.2.3.4` is missed, and
 * missing it is better than 122 false alarms that train people to ignore the
 * warning entirely.
 */
const IPV4 = /\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/g;

const looksLikeAddress = (a: string, b: string, c: string, d: string): boolean => {
  const parts = [a, b, c, d].map(Number);
  if (parts.some((n) => n > 255)) return false;
  return parts.filter((n) => n >= 10).length >= 2;
};

/** A database endpoint, either as a URL or as a host on a database port. */
const DB_URL = /\b(postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|mssql|oracle):\/\/[^\s"'<>]+/gi;
const DB_HOSTPORT = /\b[a-z0-9][a-z0-9.-]*\.[a-z]{2,}:(5432|3306|27017|6379|1433|1521|9200)\b/gi;

/**
 * Paths that carry credentials, not paths that merely exist.
 *
 * `/etc/apt` and `/etc/os-release` matched a broader first version and are
 * package-manager and OS metadata. Narrowed to the files that actually hold a
 * secret, because a rule that flags `/etc/*` flags every Linux install note in
 * the corpus.
 */
const CREDENTIAL = /(\/etc\/(?:passwd|shadow|sudoers)\b|~?\/?\.ssh\/[a-z0-9_.-]+|\bid_rsa\b|\b[\w.-]+\.(?:pem|p12|pfx|jks|keystore)\b|\bservice[-_]?account[-_.]?\w*\.json\b|(?:^|\s)\.env(?:\.\w+)?\b)/gi;

/** A link that grants access to whoever holds it. */
const SHARE_LINK = /https?:\/\/(?:docs\.google\.com|drive\.google\.com|[a-z0-9-]+\.sharepoint\.com|1drv\.ms|onedrive\.live\.com|(?:www\.)?dropbox\.com|we\.tl|wetransfer\.com)\/[^\s"'<>]+/gi;

/** A token or key pasted into a document. */
const TOKEN = /\b(?:sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{10,})\b/g;

const truncate = (s: string, n = 48) => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * Everything in this text that should be looked at before it joins the corpus.
 *
 * Returns findings grouped by kind and sample, so twelve occurrences of one
 * link are one row with a count rather than twelve rows. A wall of identical
 * warnings is read as noise.
 */
export function findSecrets(text: string): SecretFinding[] {
  const t = text ?? "";
  const grouped = new Map<string, SecretFinding>();

  const add = (kind: SecretKind, sample: string, advice: string) => {
    const key = `${kind}:${sample}`;
    const existing = grouped.get(key);
    if (existing) existing.count++;
    else grouped.set(key, { kind, sample, count: 1, advice });
  };

  for (const m of t.matchAll(IPV4)) {
    if (looksLikeAddress(m[1], m[2], m[3], m[4])) {
      add("ip", m[0], "An internal or production address. Remove it, or confirm the client agreed to share it.");
    }
  }
  for (const m of t.matchAll(DB_URL)) {
    add("db", truncate(m[0]), "A database connection string. Treat it as compromised and rotate it.");
  }
  for (const m of t.matchAll(DB_HOSTPORT)) {
    add("db", truncate(m[0]), "A database endpoint. Remove it before this document is shared.");
  }
  for (const m of t.matchAll(CREDENTIAL)) {
    add("credential", truncate(m[0].trim()), "A path to credential material. Check whether the file itself was included.");
  }
  for (const m of t.matchAll(SHARE_LINK)) {
    /*
      Truncated hard. These links ARE the secret — the token is in the path —
      so the finding names enough to locate the link and deliberately not enough
      to use it. Reported at 38 characters, which stops inside the host and the
      first path segment.
    */
    add("share_link", truncate(m[0], 38), "A link that grants access to whoever holds it. Expire it, or replace it with an attached copy.");
  }
  for (const m of t.matchAll(TOKEN)) {
    add("credential", `${m[0].slice(0, 8)}…`, "An API key or token. Rotate it now; assume it is public.");
  }

  return [...grouped.values()].sort((a, b) => b.count - a.count);
}
