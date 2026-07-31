import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from "./public-env";
import type { Database } from "./database.types";

export function createClient() {
  return createBrowserClient<Database>(SUPABASE_URL(), SUPABASE_PUBLIC_KEY());
}
