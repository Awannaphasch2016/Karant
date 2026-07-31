/**
 * The two public Supabase values, resolved once.
 *
 * Supabase is mid-migration between two key formats:
 *
 *   legacy   NEXT_PUBLIC_SUPABASE_ANON_KEY         eyJhbGciOi…   a signed JWT
 *   current  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY  sb_publishable_…
 *
 * Both are browser-safe by design and both are accepted by `@supabase/ssr`.
 * A dashboard created today hands you the second; older projects and most
 * tutorials use the first. Reading only one of them produces a blank page and
 * an "Invalid API key" in the console, with nothing pointing at the variable
 * name — so read both, and prefer the current one.
 *
 * The literal must be written out at each access. `process.env[someVariable]`
 * is not inlined by the Next.js build: it only substitutes a full static
 * member expression, so a computed lookup evaluates to undefined in the
 * browser bundle and works fine on the server, which is the worst way for this
 * to fail.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Fail with the variable name rather than letting `undefined` reach the
 * Supabase client, which reports "Invalid API key" and names nothing.
 */
function required(value: string | undefined, names: string[]): string {
  if (value && value.trim() !== "") return value;
  throw new Error(
    `Missing Supabase configuration. Set ${names.join(" or ")} in .env.local ` +
      `(Supabase dashboard > Project Settings > API), then restart the dev server — ` +
      `Next.js reads .env files once at startup.`,
  );
}

export const SUPABASE_URL = () => required(url, ["NEXT_PUBLIC_SUPABASE_URL"]);
export const SUPABASE_PUBLIC_KEY = () =>
  required(key, [
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  ]);
