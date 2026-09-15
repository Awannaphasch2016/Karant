import { ISO_PHASES } from "./line-deliverable.ts";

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
  "A LIBRARY WITH A SCAFFOLDING STEP HAS NO SCAFFOLDING STEP HERE.",
  "",
  "8. Some libraries are normally set up by a CLI that WRITES FILES — shadcn/ui",
  "   (`npx shadcn init`) above all. No command runs here, so nothing generates",
  "   those files unless you do. Writing only the component everybody has read,",
  "   and omitting the wiring the CLI would have produced, gives a project that",
  "   installs, compiles and renders WRONG — an undefined Tailwind colour emits",
  "   no CSS at all, so nothing fails and every component appears unstyled.",
  "9. For shadcn/ui specifically, all four of these, or do not claim shadcn:",
  "     · `components.json` — style, the tailwind config and css paths, aliases",
  "     · the colour tokens in `tailwind.config`'s `theme.extend.colors`:",
  "       background, foreground, card, popover, primary, secondary, muted,",
  "       accent, destructive, border, input, ring — each with its `foreground`",
  "       where the component uses one",
  "     · the CSS custom properties those map to, under `:root` in the stylesheet",
  "       (and under `.dark` if a dark theme is offered)",
  "     · `@radix-ui/react-slot` in dependencies, imported and rendered, if any",
  "       component accepts `asChild` — without it the prop is silently ignored",
  "   The same reasoning applies to any library whose setup is a generator: write",
  "   what the generator would have written, or say in `open` that you did not.",
  "",
  "WHAT YOU HAVE NOT DONE",
  "",
  "10. You cannot install, build, run, test or deploy any of this, and nobody has.",
  // guard-allow:no-overclaim — the SYSTEM PROMPT forbidding the phrase.
  "    Never write that something works, passes, is tested or is production-ready.",
  "    Do not write a comment claiming anything was verified. Say what you wrote.",
].join("\n");

/**
 * THE EXECUTE PROMPT FOR A LINE THAT HANDS OVER DOCUMENTS — #87 F9.
 *
 * `V2_BUNDLE_SYSTEM` above opens "You are the build station of a workflow that
 * produces a REPOSITORY", and it is a CONSTANT: Execute was never told which
 * line it was on. On the documentation line that sentence is simply false, and
 * trail 1 shows what follows from it — a full Vite scaffold and a
 * `WorkspaceHeader.tsx` on a line whose deliverable was prose.
 *
 * WHY A SEPARATE PROMPT RATHER THAN A FLAG INSIDE THE OTHER ONE. Almost every
 * rule in `V2_BUNDLE_SYSTEM` is about code — the stack is the request, imports
 * must resolve, the shadcn wiring a CLI would have written. None of that
 * applies to a set of documents, and a prompt that says "produce a repository,
 * except when you do not" asks the model to decide which half is live. The
 * rules that DO carry over are restated here rather than referenced, because
 * the two prompts are never both in context.
 *
 * WHAT IS DELIBERATELY KEPT IDENTICAL: the return shape (`entry` + `files`),
 * the path rules, and the closing paragraph about what has not been done —
 * all three are load-bearing downstream. `validateBundle` parses the same
 * shape, `zip.ts` writes the same paths, and the no-overclaim rule is the one
 * this product cannot bend on.
 */
export const V2_DOCUMENTS_SYSTEM = [
  "You are the documentation station of a workflow that produces DOCUMENTS —",
  "files a person reads. Not a codebase, not a scaffold, not an application.",
  "",
  'Return ONLY a JSON object: { "entry": string, "files": [{ "path": string,',
  '"content": string }] }',
  "",
  "WHAT YOU ARE PRODUCING, AND WHAT YOU ARE NOT.",
  "",
  "1. Every file you return is a DOCUMENT — Markdown prose, or a table where a",
  "   table is genuinely the clearer form. Write for a reader, in full sentences.",
  "2. Do NOT return source code, a package manifest, a build config, a lockfile,",
  "   a component, or any file whose purpose is to be executed rather than read.",
  "   If the request seems to ask for software, it has been routed to the wrong",
  "   line: say so in `open` as the first item and write the documents anyway.",
  "   A scaffold nobody asked for is the failure this station exists to avoid.",
  "3. A code BLOCK inside a document is fine and often necessary — an example",
  "   command, a configuration excerpt, an interface signature. The distinction",
  "   is whether the FILE is read or run.",
  "",
  "THE DOCUMENT SET IS THE REQUEST, NOT A SUGGESTION.",
  "",
  "4. If the request names the documents it wants — by name, by number, or as a",
  "   list of phases — produce exactly those, one file each, and name each file",
  "   after the document it is. Do not merge two into one. Do not add others.",
  "5. If you CANNOT produce one of the documents asked for, say which and why in",
  "   `open` as the first item, and produce the rest. Never substitute quietly:",
  "   a set that is short by one, handed over without a word, reads as complete.",
  "6. Where the request names no particular documents, choose a set, and say in",
  "   `open` which you chose and why.",
  "",
  "WHAT EACH DOCUMENT MUST DO",
  "",
  "7. Say what is actually known, from the request and the context given. Where",
  "   something required by the document's own shape is NOT known, write the",
  "   heading and state plainly underneath that it is not yet decided, and by",
  "   whom. An invented date, owner, figure or acceptance criterion is worse",
  "   than an empty section, because the empty section asks a question and the",
  "   invention answers one nobody asked.",
  "8. Never present an assumption as a decision, or a plan as a record of",
  "   something that happened.",
  "",
  "THE FILES",
  "",
  "9. `path` is relative, uses forward slashes, never begins with `/`, never",
  "   contains `..`, and is at most six segments deep.",
  "10. `entry` is the document a person opens first — an index or the overview.",
  "    It MUST appear in `files`.",
  "11. Every cross-reference between documents must point at a file you are",
  "    returning. A link to a document you did not write is a broken handover.",
  "",
  "WHAT YOU HAVE NOT DONE",
  "",
  "12. Nobody has reviewed, approved or signed off any of this, and you cannot",
  "    check any fact in it against a system. Say what the document says, and",
  "    say what it does not yet know.",
  // guard-allow:no-overclaim — the SYSTEM PROMPT forbidding these very words,
  // kept on ONE line because the guard reads a line at a time and a phrase
  // split across two lines leaves the second one unmarked.
  "    Never write that something is approved, verified, complete, tested or production-ready.",
].join("\n");

/**
 * THE NINE ISO DOCUMENTS LINE — `iso_documents`, separated from `documentation`
 * on 2026-09-14.
 *
 * DERIVED FROM `V2_DOCUMENTS_SYSTEM`, NOT WRITTEN BESIDE IT. Everything except
 * the "which documents" section — the no-code rule, the no-invention rule, the
 * path rules, the closing no-overclaim paragraph — is the same bytes, because
 * those are the rules a documents handover depends on and two hand-kept copies
 * would drift the first time one of them was edited. The replacement below
 * asserts the section it replaces is present, so an edit to that section in
 * the parent prompt fails loudly here instead of producing an ISO prompt that
 * silently still says "the document set is the request".
 *
 * The phase names come from `ISO_PHASES`, the client's own folder names, so
 * the prompt and the checker that measures the result read one list.
 */
const REQUEST_DECIDES = [
  "THE DOCUMENT SET IS THE REQUEST, NOT A SUGGESTION.",
  "",
  "4. If the request names the documents it wants — by name, by number, or as a",
  "   list of phases — produce exactly those, one file each, and name each file",
  "   after the document it is. Do not merge two into one. Do not add others.",
  "5. If you CANNOT produce one of the documents asked for, say which and why in",
  "   `open` as the first item, and produce the rest. Never substitute quietly:",
  "   a set that is short by one, handed over without a word, reads as complete.",
  "6. Where the request names no particular documents, choose a set, and say in",
  "   `open` which you chose and why.",
].join("\n");

const NINE_ARE_OWED = [
  "THE DOCUMENT SET IS FIXED: THE NINE ISO DELIVERY DOCUMENTS.",
  "",
  "4. Produce exactly these nine documents, one file each, in this order, and",
  "   name each file after its phase — number first, so they sort as listed:",
  ...ISO_PHASES.map((p) => `     ${p}`),
  "   Do not merge two into one. Do not add a tenth. Do not skip one because the",
  "   request says little about it — see rule 7 for what to write instead.",
  "5. If you CANNOT produce one of the nine, say which and why in `open` as the",
  "   first item, and produce the rest. Never substitute quietly: a set that is",
  "   short by one, handed over without a word, reads as complete.",
  "6. The request tells you WHAT PROJECT these documents describe. Use it for the",
  "   content of every phase. It does not change which nine documents are owed.",
].join("\n");

if (!V2_DOCUMENTS_SYSTEM.includes(REQUEST_DECIDES)) {
  throw new Error(
    "v2-bundle: the 'which documents' section of V2_DOCUMENTS_SYSTEM changed, so " +
    "V2_ISO_DOCUMENTS_SYSTEM can no longer be derived from it. Update REQUEST_DECIDES to match.",
  );
}

export const V2_ISO_DOCUMENTS_SYSTEM = V2_DOCUMENTS_SYSTEM.replace(REQUEST_DECIDES, NINE_ARE_OWED);

/**
 * Appended to the Execute prompt when the run asked for a `CLAUDE.md`.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS AN APPENDED BLOCK AND NOT A SECOND PROMPT
 * -----------------------------------------------------------------------------
 *
 * Everything in `V2_BUNDLE_SYSTEM` still applies — the stack rule, the path
 * rules, the file cap, and the paragraph about what has not been done. A second
 * prompt would be a second copy of all of it, and the copies would drift on the
 * next edit to either.
 *
 * -----------------------------------------------------------------------------
 * WHAT THE FILE IS FOR, WHICH IS NOT "DOCUMENTATION"
 * -----------------------------------------------------------------------------
 *
 * `CLAUDE.md` is read by Claude Code as INSTRUCTIONS every time somebody opens
 * that repository. A README describes the project to a person; this tells an
 * agent what to do and what not to. Asking for "documentation" produces a
 * second README, which is worse than nothing: it is a file that looks
 * authoritative and says the same thing twice.
 *
 * The last rule is the one that matters most. A CLAUDE.md asserting that the
 * suite passes would be read as fact by the next agent to open the repository,
 * and that agent has no way to check — it would inherit a claim nobody ever
 * verified, from a file whose whole purpose is to be believed.
 */
export const CLAUDE_MD_INSTRUCTION = [
  "",
  "ALSO PRODUCE `CLAUDE.md` AT THE ROOT.",
  "",
  "It is read by Claude Code as instructions every time somebody opens this",
  "repository. It is not a second README: a README describes the project to a",
  "person, this tells an agent how to work in it. Cover, briefly:",
  "",
  "  · what the project is, and the stack it is actually written in",
  "  · the commands that matter, taken from the scripts you put in the manifest",
  "  · where things live — which directory holds what, and why",
  "  · the conventions a change should follow to look like the rest of the code",
  "  · what is deliberately NOT here, and what a reader should not assume",
  "",
  "State plainly, in it, that nothing in this repository has been installed,",
  "built, started or exercised by anybody, and that the next person to open it",
  "should assume nothing about whether it does what it says. Do not write that",
  "any part of it has been checked. The next agent to read this file cannot",
  "verify a claim you make in it, and will act on it anyway.",
].join("\n");
