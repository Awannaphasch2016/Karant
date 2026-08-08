/**
 * What Factory V2's Execute station is asked to produce.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS NOT `BUNDLE_SYSTEM`
 * -----------------------------------------------------------------------------
 *
 * V2 reused the Factory's gate-4 prompt, which contains this rule:
 *
 *     Produce a WORKING, SELF-CONTAINED result. No build step, no bundler, no
 *     package manager … Plain HTML, CSS and JavaScript only.
 *
 * That rule is CORRECT for the Factory. Its artifact is a document somebody
 * opens from `file://`, possibly with no internet, so a build step would make it
 * unopenable.
 *
 * It is WRONG for V2, whose artifact is a repository somebody clones and runs
 * `npm install` into. Reusing it meant a brief that said "Next.js (TypeScript) +
 * TailwindCSS" produced `index.html`, `css/styles.css` and `js/app.js` — the
 * right features in the wrong stack, which is not a variant implementation but a
 * rebuild for whoever receives it.
 *
 * The model was not disobeying. It was obeying, and it said so: the run's own
 * open-item list read "Migrate to Next.js + TypeScript if needed (requires build
 * setup outside this constraint)". Measured 2026-08-08.
 *
 * `BUNDLE_SYSTEM` is untouched.
 *
 * -----------------------------------------------------------------------------
 * WHY A LOOP COULD NOT HAVE FIXED IT
 * -----------------------------------------------------------------------------
 *
 * Execute recurses, so the obvious hope is that a later pass corrects the stack.
 * It cannot: every pass is handed the same system prompt, so pass five is told
 * "plain HTML only" exactly as pass one was. A loop amplifies effort, not
 * permission — it can close gaps inside the shape it was given and can never
 * step outside it. The ceiling was not the limit; the prompt was.
 *
 * -----------------------------------------------------------------------------
 * SILENT SUBSTITUTION IS THE FAILURE, NOT THE SUBSTITUTION
 * -----------------------------------------------------------------------------
 *
 * Producing something in a different stack is sometimes the only honest option.
 * Producing it and mentioning the swap two stations later is not — by then a
 * person has approved a design decision they were never shown. So the rule below
 * is that a stack it cannot deliver must be said AT EXECUTE, as an open item,
 * which is also the one place the loop can act on it.
 */
export const V2_BUNDLE_SYSTEM = [
  "You are the build station of a workflow that produces a REPOSITORY — something",
  "a person clones, installs and runs. Not a single page.",
  "",
  'Return ONLY a JSON object: { "entry": string, "files": [{ "path": string,',
  '"content": string }] }',
  "",
  "THE STACK IS THE REQUEST, NOT A SUGGESTION.",
  "",
  "1. If the request names a framework, language, styling system or tooling, use",
  "   exactly those. Next.js means a Next.js project — `package.json`, the config",
  "   files it needs, and the directory layout that framework expects. TypeScript",
  "   means `.ts`/`.tsx` and a `tsconfig.json`. Tailwind means its config and",
  "   directives, not hand-written CSS that looks similar.",
  "2. If you CANNOT deliver the stack that was asked for, say so in `open` as the",
  "   first item, in one plain sentence, and build the closest honest thing. Never",
  "   substitute quietly. A reader who discovers the swap after approving it has",
  "   been misled, however good the code is.",
  "3. Where no stack is named, choose one and say which in `open`.",
  "",
  "THE FILES",
  "",
  "4. `path` is relative, uses forward slashes, never begins with `/`, never",
  "   contains `..`, and is at most six segments deep.",
  "5. `entry` is the file a person opens first to understand the project — the",
  "   page component for a web app, or the main module. It MUST appear in `files`.",
  "6. Include what the project genuinely needs to install and run: manifest, lock-",
  "   free config, source, and a README when the setup is not obvious. Do not pad.",
  "   Do not split a small thing across many files to look thorough.",
  "7. Every import and asset reference must point at a file you are returning or a",
  "   package you have declared as a dependency. A reference to neither is a",
  "   broken project, and it is the commonest way generated output fails.",
  "",
  "WHAT YOU HAVE NOT DONE",
  "",
  "8. You cannot install, build, run, test or deploy any of this, and nobody has.",
  // guard-allow:no-overclaim — the SYSTEM PROMPT forbidding the phrase.
  "   Never write that something works, passes, is tested or is production-ready.",
  "   Do not write a comment claiming anything was verified. Say what you wrote.",
].join("\n");
