"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { useEffect, useState } from "react";

/**
 * Filter the project list by name.
 *
 * Same shape as the document filter, and the same reasoning: the query runs in
 * SQL over every project this user can see, not over the page's slice. A
 * client-side filter would be honest only until the list outgrew
 * `PROJECT_LIMIT`, and then it would confidently report nothing for a project
 * that exists.
 *
 * It also matches the SLUG, not just the name. Project names here are Thai;
 * slugs are Latin. Someone who cannot type Thai on the keyboard in front of
 * them can still find `ทุ่นทะเล` by typing part of its slug — which is the
 * situation this corpus creates for half the people who will use it.
 */
export function ProjectSearch({ total }: { total: number }) {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const current = params.get("q") ?? "";
  const [value, setValue] = useState(current);

  useEffect(() => { setValue(current); }, [current]);

  useEffect(() => {
    if (value === current) return;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(params.toString());
      if (value.trim()) next.set("q", value.trim());
      else next.delete("q");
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
        placeholder={t("projects.filter")}
        aria-label={t("search.projectAria")}
        className="k-select px-3 py-2 text-sm"
        style={{ minWidth: "14rem" }}
        spellCheck={false}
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
