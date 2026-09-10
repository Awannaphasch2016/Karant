import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The hierarchy trail — Company → Projects → Workflows → Conversation (#91).
 *
 * ONE component so every level of the hierarchy draws its ancestry the same
 * way. Before this, the project workspace drew its own `<nav>` inline and the
 * conversation page folded the project link into its `<h1>` — two renderings
 * of the same idea, which is how they drift. The "Company" level is the
 * OrgSwitcher in the shell, deliberately not repeated here: the trail starts
 * where navigation inside the company starts, at Projects.
 *
 * Purely presentational, i18n-free on purpose: labels arrive already
 * translated (or are data values — a project name is never translated), and
 * `ariaLabel` is passed in so this file holds no user-facing string. Works in
 * server and client components alike.
 *
 * A crumb without `href` is the CURRENT level and renders as text — the page
 * you are on is not a link to itself.
 */
export type Crumb = { href?: string; label: ReactNode };

export function Breadcrumbs({
  ariaLabel,
  items,
  className,
}: {
  ariaLabel: string;
  items: Crumb[];
  className?: string;
}) {
  return (
    <nav aria-label={ariaLabel} className={`k-muted text-sm ${className ?? ""}`.trim()}>
      {items.map((c, i) => (
        <span key={i}>
          {i > 0 && <span aria-hidden="true"> › </span>}
          {c.href ? (
            <Link href={c.href} className="hover:underline">
              {c.label}
            </Link>
          ) : (
            <span>{c.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
