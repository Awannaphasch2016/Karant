"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/provider";

/**
 * Filter the document table by filename.
 *
 * ---------------------------------------------------------------------------
 * IN THE URL, NOT IN COMPONENT STATE
 * ---------------------------------------------------------------------------
 *
 * The filter runs in SQL against the whole project, not over the thirty rows
 * this page happens to be showing. On a 52-document project a client-side
 * filter would search page one and quietly report nothing for a file sitting on
 * page two — worse than no search, because it answers confidently.
 *
 * Keeping it in the query string is what makes that possible: the server
 * component re-runs with `q`, and the result is a link someone can send.
 *
 * ---------------------------------------------------------------------------
 * IT RESETS THE PAGE
 * ---------------------------------------------------------------------------
 *
 * Typing a filter while on page 2 of 2 would otherwise land on an empty page 2
 * of a one-page result and read as "no matches". Every keystroke drops `page`.
 */
export function DocumentSearch({ total }: { total: number }) {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const current = params.get("q") ?? "";
  const [value, setValue] = useState(current);

  // Keep in step when the URL changes underneath — a back button, or a link.
  useEffect(() => { setValue(current); }, [current]);

  /*
    Debounced, because every keystroke is a server round trip and a Postgres
    query. 250ms is long enough to swallow a burst of typing and short enough
    that the table feels attached to the box.
  */
  useEffect(() => {
    if (value === current) return;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(params.toString());
      if (value.trim()) next.set("q", value.trim());
      else next.delete("q");
      next.delete("page");
      router.replace(`?${next.toString()}`, { scroll: false });
    }, 250);
    return () => clearTimeout(timer);
  }, [value, current, params, router]);

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t("search.documentPlaceholder")}
        aria-label={t("search.documentAria")}
        className="k-select px-3 py-2 text-sm"
        style={{ minWidth: "16rem" }}
        spellCheck={false}
        /*
          A Thai corpus means a Thai filename is a normal thing to type here,
          so the field must render Thai even though the interface is English.
        */
        lang="th"
      />
      {current && (
        <span className="k-muted text-xs">
          {total === 1
            ? t("search.matchesOne", { query: current })
            : t("search.matchesMany", { count: total, query: current })}
        </span>
      )}
    </div>
  );
}
