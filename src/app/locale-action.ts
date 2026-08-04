"use server";

import { cookies } from "next/headers";
import { asLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from "@/lib/i18n/config";

/**
 * Remember which language the interface should speak.
 *
 * ---------------------------------------------------------------------------
 * WHY A SERVER ACTION AND NOT `document.cookie`
 * ---------------------------------------------------------------------------
 *
 * The locale is read on the SERVER, in the root layout, to pick the dictionary
 * and set `<html lang>`. Writing the cookie in the browser and calling
 * `router.refresh()` would usually work and would sometimes not: the refresh can
 * be served from the router cache, which was populated before the cookie
 * changed, so the page comes back in the old language and pressing the button
 * again appears to do nothing.
 *
 * Setting it here makes the write and the re-render one round trip, in that
 * order, with no cache in between.
 *
 * ---------------------------------------------------------------------------
 * NOT httpOnly, AND THAT IS CORRECT
 * ---------------------------------------------------------------------------
 *
 * This carries no authority: it selects a dictionary and nothing else. Every
 * permission decision is made by RLS against the session cookie, which IS
 * httpOnly. Marking a display preference httpOnly would imply it guards
 * something.
 *
 * `asLocale` narrows it anyway, because a cookie is user input and an unchecked
 * value would reach a `Record` lookup.
 */
export async function setLocale(next: string): Promise<void> {
  const store = await cookies();
  store.set(LOCALE_COOKIE, asLocale(next), {
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: "lax",
    httpOnly: false,
  });
}
