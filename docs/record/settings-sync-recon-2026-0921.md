# Settings sync across multiple Claude instances — recon, 2026-09-21

**Question**, asked by Anak 2026-09-21: *"syncing the settings to multiple Claude
instances — what are the ways people commonly do it? Do a recon pull online and
on the toolbox around it."* Asked with a concrete instinct attached: put the
canonical config in the cloud and materialise it locally, so there is nothing to
manage per machine.

**The situation this has to be usable against.** Claude Code reads hook and
permission config from `.claude/settings.json` (tracked) and
`.claude/settings.local.json` (gitignored) from local disk. It cannot read S3 or
a URL. This repo has 7 hook registrations in the tracked file and 2 in the
gitignored one; the 2 local ones name absolute paths under
`/home/codespace/.claude/` that exist on one box. `scripts/guards/rules/hook-placement.mjs`
now fails when a `$CLAUDE_PROJECT_DIR`-relative hook sits in the gitignored file,
when a command appears in both, or when a tracked hook names an absolute machine
path. There is an S3 "mind" store (`s3://karant-mind`, versioned).

**Deliberately out of scope**: secret *delivery* (Doppler already owns that, and
nothing here should become a second secrets channel); MCP server configuration
beyond where it touches settings precedence; the Agent SDK's own
`settingSources` beyond one note; Windows-only mechanisms except where a path
had to be recorded; any comparison of these tools on ergonomics or popularity.

**Method**: primary sources only — Anthropic's own Claude Code documentation at
`code.claude.com/docs`, and each tool's own documentation site, repository
README or man page. No blog, no listicle, no "top 10 dotfile managers". Every
quotation below was pulled from the fetched page, not from a search snippet.
Nothing was installed. The only local commands run were read-only:
`claude --help`, `claude plugin --help`, `claude --version`, `git ls-files`,
`git check-ignore`, and `cat` over this repo's own files.

**Local install measured**: `claude --version` → `2.1.237 (Claude Code)`, on
2026-09-21. Several documented behaviours below carry a minimum version above
that; where so, it is marked, because the doc describes a product that this box
is not yet running.

---

## 1 · What Anthropic's own documentation says

### 1.1 Precedence — five levels, and the repo's two files sit in the middle

Source: <https://code.claude.com/docs/en/settings> (accessed 2026-09-21; the
older `docs.anthropic.com/en/docs/claude-code/settings` 301-redirects here).

> Claude Code reads settings from four files, and an organization can also
> deliver managed settings from the claude.ai console.

Verbatim, the order:

> In order, highest precedence first:
>
> 1. **Managed settings**: settings your organization deploys, by a
>    `managed-settings.json` file, an MDM policy, or server-managed settings
>    from the claude.ai console. Nothing you set overrides them […]
> 2. **Command line arguments**: flags you pass when you start `claude` from a
>    terminal, for one session […]
> 3. **Project local settings** (`.claude/settings.local.json`): your personal
>    settings for this project.
> 4. **Shared project settings** (`.claude/settings.json`): settings your team
>    checks into source control.
> 5. **User settings** (`~/.claude/settings.json`): your personal settings for
>    every project.

Two properties of that stack matter here and are easy to get wrong.

**Lists merge; they do not override.**

> When you set the same list key, such as `permissions.allow`, in more than one
> file, Claude Code combines the lists instead of picking one, so each file can
> add entries without removing another file's.

This is the documented reason the duplicate-hook defect this repo's guard now
catches was possible at all: a hook command present in both the tracked and the
gitignored file is not a conflict Claude Code resolves — both registrations
survive the merge and both fire. The guard is not defending against a
misunderstanding of precedence; it is defending against the documented merge
semantics.

**The local file is scoped to the machine by design, and the docs say so.**

> **`acme-app/.claude/settings.local.json`**: your `acme-app/` only. Claude Code
> adds it to your global git excludes the first time it writes the file, so it
> stays out of your commits

and, for cloud sessions:

> **User and project local settings** (`~/.claude/settings.json` and
> `.claude/settings.local.json`): not read. Both stay on your machine, and the
> local file isn't in the clone.
> — <https://code.claude.com/docs/en/settings#settings-in-cloud-sessions>

The cloud-environments page states the rule as an instruction:

> To make your own configuration available in cloud sessions, commit it to the repo.
> — <https://code.claude.com/docs/en/cloud-environments#what-carries-over-from-your-setup>

That table is the clearest independent confirmation of this repo's guard. A
`.claude/settings.json` hook reaches a cloud session ("Yes, in a session with one
repository — Part of the clone"); a `settings.local.json` hook reaches nothing
but the box it is on. A portable hook stranded in the gitignored file is not
merely un-shared between laptops — it is absent from every web, desktop-app and
mobile-started session as well.

### 1.2 Reload — most edits take effect without a restart

The brief for this recon stated that Claude Code reads settings "at SESSION
START". The documentation says that is true only of a named minority of keys:

> Claude Code watches your settings files and reloads them when they change, so
> it applies most edits to the running session without a restart, including
> edits to `permissions`, `hooks`, and credential helpers such as `apiKeyHelper`.
> Claude Code also loads a settings file you create mid-session if its folder
> existed when the session started.

The keys that *do* wait: `model`, `effortLevel`, `modelSettings`, and admin-side
keys such as `requiredMinimumVersion`. **Hooks are explicitly on the
reload-without-restart list.** This changes the staleness arithmetic in §3
materially: a materialise step that writes `.claude/settings.json` reaches a
*running* session, not only the next one.

### 1.3 There is no `extends`, no include, and no URL

Checked against the full settings reference
(<https://code.claude.com/docs/en/settings-reference>, accessed 2026-09-21),
asking specifically whether any key imports, extends or includes another settings
file, or points at a remote location. The answer returned was that no such key is
listed; settings are self-contained within the five sources above.

**Marked as a bounded negative, not a proof.** I read the reference index page
(the key/description/scope table), not every individual key entry, and the index
is generated from the same source as the entries. I found no import mechanism and
no documentation page describing one. Anak's instinct — "put the canonical config
in the cloud and materialise it locally" — is therefore not something the file
format itself supports. Something outside Claude Code has to write the file.

### 1.4 Yes, there is an official remote mechanism, and its name is **server-managed settings**

Source: <https://code.claude.com/docs/en/server-managed-settings> (accessed
2026-09-21).

> Server-managed settings let organization Owners centrally configure Claude Code
> from **Admin Settings > Claude Code > Managed settings** in the claude.ai
> console. Claude Code clients fetch these settings automatically when users
> authenticate with an eligible credential on a platform where server-managed
> delivery is supported.

It is exactly the shape Anak described — canonical copy in the cloud, no
per-machine management — and it carries hooks:

> All settings available in `settings.json` are supported except those restricted
> to OS-level policy delivery […] This includes hooks, environment variables, and
> managed-only settings like `allowManagedPermissionRulesOnly`.
>
> Hooks use the same format as in `settings.json`.

Staleness is documented precisely:

> Claude Code fetches settings from Anthropic's servers at startup and polls for
> updates hourly during active sessions.

and

> Save your changes. Claude Code clients receive the updated settings on their
> next startup or hourly polling cycle.

The caching behaviour is the part worth copying as a *pattern* regardless of
whether this repo ever uses the mechanism:

> Cached settings apply immediately at startup […]
> Cached settings persist through network failures. If the startup fetch fails,
> Claude Code warns in interactive sessions that the cached policy is in effect

and the opt-in fail-closed switch:

> To stop clients from starting on cached or absent server-managed settings, set
> `forceRemoteSettingsRefresh: true` in your managed settings. […] the CLI blocks
> at startup until remote settings are freshly fetched. If the fetch fails, the
> CLI exits rather than proceeding without the policy.

That is a cloud-canonical config with a local cache, an hourly refresh, an
explicit stale warning, and an optional refusal to run stale at all. It is the
reference design for the question asked.

**Three reasons it does not answer *this* repo's question.**

1. **Plan gate.** "Server-managed settings are available for Claude for Teams and
   Claude for Enterprise customers." Requirements: "Claude for Teams or Claude
   for Enterprise plan" and "The Owner or Primary Owner role in your Claude
   organization". Whether this account holds such a plan is **not established** —
   see *What I could not establish*.
2. **Scope.** "Settings apply uniformly to all users in the organization.
   Per-group configurations are not yet supported." It is an organization-wide
   policy tier, not a per-repository config channel. The 7 hooks in this repo are
   repo-specific; pushing them to every session in the organization is the wrong
   shape.
3. **It sits at the *top* of the stack, not the middle.** Managed settings
   override everything, and cannot be overridden locally. A hook belonging to one
   project should not be unopposable in every other project.

There is a fourth, operational, reason worth recording: a hook delivered this way
prompts each developer.

> Because hooks execute shell commands, users in interactive sessions see a
> security approval dialog before Claude Code applies them.

### 1.5 Endpoint-managed settings, and `policyHelper` — the "compute it at startup" hook

Source: <https://code.claude.com/docs/en/managed-settings> (accessed 2026-09-21).

The file-based path, with the exact locations:

> * **macOS**: `/Library/Application Support/ClaudeCode/managed-settings.json`
> * **Linux and WSL**: `/etc/claude-code/managed-settings.json`
> * **Windows**: `C:\Program Files\ClaudeCode\managed-settings.json`

Four delivery mechanisms, each with its own documented refresh cadence — this is
the staleness table the question in §3 is really asking for, already written down
by the vendor:

| Mechanism | When Claude Code reads it (verbatim) |
|---|---|
| Server-managed settings | "Fetched at startup and polled hourly" |
| MDM or OS-level policy | "Read at startup and checked for changes every 30 minutes" |
| File-based (`managed-settings.json`) | "Read at startup and reloaded when a file changes" |
| HKCU registry, Windows and WSL | "Read at startup and checked for changes every 30 minutes" |

A file-based policy can also be split, which is the managed-tier analogue of the
tracked/local split this repo is arguing about:

> If several teams own parts of one policy, put each part in its own file in
> `managed-settings.d/`, next to `managed-settings.json` in the same system
> directory, instead of editing one shared file. […] Claude Code merges
> `managed-settings.json` first, then every `*.json` file in the directory in
> alphabetical order.

And the mechanism closest to "materialise the config from wherever you like,
just before the tool starts":

> A `policyHelper` is an executable your MDM policy or managed settings file
> names, and Claude Code runs it to compute managed settings at startup. When the
> selected source configures one and the helper emits a `managedSettings` object,
> that output changes what Claude Code reads […] **The emitted `managedSettings`
> object is the only managed settings for the session**

with a documented re-run interval: `policyHelper.refreshIntervalMs` —
"Re-run the helper in the background on an interval". A `policyHelper` that read
`s3://karant-mind` and emitted a settings object would be exactly Anak's design,
sanctioned by the vendor. It is **Managed scope only** (settings-reference Scope
column: `Managed`), so declaring it still requires writing
`/etc/claude-code/managed-settings.json` on each machine — the bootstrap problem
moved one level down, not removed. And it is a policy tier: everything it emits
is unopposable.

### 1.6 Plugins DO carry hooks, and a repo can declare them — this is the real candidate

Source: <https://code.claude.com/docs/en/plugins> and
<https://code.claude.com/docs/en/discover-plugins> (both accessed 2026-09-21).

The brief's hypothesis was right. A plugin's component directories, verbatim from
the structure table, include `hooks/` — "Event handlers in `hooks.json`" — along
with `skills/`, `commands/`, `agents/`, `.mcp.json`, `.lsp.json`, `monitors/`,
`bin/` and a plugin-root `settings.json`. From the hooks reference:

> Define plugin hooks in `hooks/hooks.json` with an optional top-level
> `description` field. When a plugin is enabled, its hooks merge with your user
> and project hooks.

and the path variable that makes them portable:

> `${CLAUDE_PLUGIN_ROOT}` […] the plugin's installation directory, for scripts
> bundled with a plugin.

That is the plugin analogue of this repo's `$CLAUDE_PROJECT_DIR` convention, and
it is what makes a plugin hook machine-independent by construction.

The docs also state the migration path from exactly this repo's position:

> Copy the `hooks` object from your `.claude/settings.json` or
> `settings.local.json`, since the format is the same.

and the standalone-vs-plugin decision table:

> | **Standalone** (`.claude/` directory) | Personal workflows, project-specific customizations, quick experiments |
> | **Plugins** […] | Sharing with teammates, distributing to community, versioned releases, reusable across projects |

Distribution, for a private repo, is documented:

> Team admins can set up automatic marketplace installation for projects by
> adding marketplace configuration to `.claude/settings.json`. Once a team member
> trusts the repository folder, Claude Code adds these marketplaces without a
> further prompt.

```json
{
  "extraKnownMarketplaces": {
    "my-team-tools": {
      "source": { "source": "github", "repo": "your-org/claude-plugins" }
    }
  }
}
```

Both `extraKnownMarketplaces` and `enabledPlugins` carry Scope **"Any file"** in
the settings reference, so a tracked `.claude/settings.json` may set them. Private
hosting is supported — "To keep a plugin internal to your team, host the
marketplace in a private repository."

**Two limits, both documented, both load-bearing.**

*Adding a marketplace is not installing a plugin.*

> As of Claude Code v2.1.195, adding the marketplace doesn't install plugins that
> come from an external source, on any path that loads plugins. A plugin that
> only the project's `.claude/settings.json` enables, and that comes from an
> external source such as a GitHub repository or npm package, doesn't load until
> the team member installs it. Until then, Claude Code reports the plugin as not
> installed and shows the `claude plugin install` command to run.

So the first run on a new machine is still a manual step — but a *named, printed*
one, which is a materially better failure than a hook silently not existing.

*Updates are eventually-consistent, with a randomised delay.*

> Claude Code checks for marketplace and plugin updates after your session starts,
> with a random delay of up to ten minutes, so the running session keeps using the
> versions it loaded at launch. If any plugins were updated, you'll see a
> notification prompting you to run `/reload-plugins`, or the new versions load on
> your next launch.

and, for an org marketplace, an admin can force the setting on:

> Administrators can also set `"autoUpdate": true` on each
> `extraKnownMarketplaces` entry in managed settings to enable auto-update for an
> organization marketplace without requiring each user to toggle it.

Measured locally: `claude plugin --help` on v2.1.237 lists `details`, `disable`,
`enable`, `eval`, `init|new`, `install|i`, `list`, and `marketplace`. The brief
listed four; there are eight. `claude plugin init <name>` "Scaffold a new plugin
at `~/.claude/skills/<name>/` (auto-loads next session as `<name>@skills-dir`)" —
note that is the *user* directory, so it auto-loads per machine, not per repo.

### 1.7 The two remaining official affordances

**`--settings <file-or-json>`.** Confirmed present on this box in
`claude --help`: "Path to a settings JSON file or a JSON string to load
additional settings from". Per the precedence doc it sits above every file except
managed, lasts one session, and "doesn't write to any file". This is the one
official hook for *materialise-then-point-at-it*: a wrapper could fetch from S3 to
a temp path and exec `claude --settings <that path>`, and nothing on disk drifts
because nothing on disk was written. Its cost is that every launcher — terminal
alias, IDE extension, desktop app, cloud session — would have to pass it, and the
IDE and cloud launchers are not under a wrapper's control.

**`ConfigChange` hook.** From <https://code.claude.com/docs/en/hooks> (accessed
2026-09-21): it fires "When a configuration file changes during a session", and
matches on configuration source with matcher values `user_settings`,
`project_settings`, `local_settings`, `policy_settings`, `skills`. The
managed-settings page says what it does *not* cover:

> To log edits to local settings files, including `managed-settings.json`, use
> `ConfigChange` hooks. Claude Code doesn't run them when server-managed settings
> arrive or refresh, or when an MDM profile or registry policy changes, and a hook
> can't block a `policy_settings` change.

This is the only in-product event that could drive a drift check at the moment
drift is introduced. It observes; it does not enforce.

---
### 1.8 Two more official sync surfaces, found while checking §1.6

Source: <https://code.claude.com/docs/en/plugins-reference> (accessed 2026-09-21).

**Plugins synced from a claude.ai account.** This is the closest thing Anthropic
ships to "sync my setup to every Claude instance I use", and it is about plugins
rather than settings:

> Claude Code loads plugins enabled for your claude.ai account, including plugins
> your organization turns on for its members, alongside plugins you install from
> marketplaces. It downloads each one into `~/.claude/plugins/synced/` and loads
> it as `<name>@synced`, with no marketplace and no install record. A synced
> plugin runs with the same trust as a marketplace plugin you installed: its
> skills, agents, hooks, MCP servers, and LSP servers all load.

Staleness: "In terminal sessions where you sign in with your claude.ai account,
Claude Code checks your account once each time it starts […] If you enable a
plugin on claude.ai while a session is running, Claude Code downloads it the next
time it starts." Requires **v2.1.273 or later** for terminal sessions — this box
is on 2.1.237, so **this path is not available here today**. Cowork and cloud
sessions download them at session start regardless.

An organization can make one non-removable: "You can't turn off a plugin that
your organization marks as required on claude.ai."

**Skills-directory plugins — a plugin with no install step, checked into the repo.**

> Any folder under a skills directory that contains a `.claude-plugin/plugin.json`
> manifest is loaded as a plugin named `<name>@skills-dir` on the next session,
> with no marketplace and no install step. […] the plugin is discovered in place
> rather than copied into the plugin cache.

and, for project scope:

> A project-scope plugin is checked into the repository and reaches every
> collaborator who clones it. Because that content comes from the repository
> rather than from you, it loads only after the same trust gate that governs
> project allow rules in `.claude/settings.json`

This removes the §1.6 first-run manual install entirely — `.claude/skills/<name>/`
in *this* repo, with a manifest and a `hooks/hooks.json`, is a plugin that arrives
with `git pull` and loads on the next session. Three documented constraints:
background monitors do not load at project scope, MCP servers it declares still
take per-server approval, and

> Project-scope `@skills-dir` plugins load only from the `.claude/skills/` of the
> session's primary working directory. They don't walk up to the repository root
> […] so launching from a subdirectory misses a plugin that lives at the repo
> root.

A hook that silently does not exist when you started `claude` one directory down
is the same failure class this repo's guard was written against. Recorded as a
real cost of that route.

**On the negative in §1.3, now better supported.** The documentation index
(<https://code.claude.com/docs/llms.txt>, accessed 2026-09-21) lists twelve pages
touching settings, managed policy and plugins. None describes remote, URL-based
or synced *settings* beyond `managed-settings` and `server-managed-settings`; the
only "synced" mechanism in the index is plugin sync above. That is as strong as a
negative gets without reading the product's source.

### 1.9 What this repo's two "machine-specific" hooks actually are

Measured 2026-09-21 by parsing both files (7 tracked, 2 local — the counts in the
brief are correct):

```
TRACKED 7
  SessionStart     "$CLAUDE_PROJECT_DIR/.claude/hooks/session-start.sh"
  PreToolUse       node "$CLAUDE_PROJECT_DIR/scripts/hooks/agent-dispatch-log.mjs"
  PreToolUse       node "$CLAUDE_PROJECT_DIR/scripts/hooks/main-thread-guard.mjs"
  SubagentStop     node "$CLAUDE_PROJECT_DIR/scripts/hooks/verdict-checkpoint.mjs"
  SubagentStop     node "$CLAUDE_PROJECT_DIR/scripts/hooks/agent-finish-log.mjs"
  Stop             node "$CLAUDE_PROJECT_DIR/scripts/hooks/gap-checkpoint.mjs"
  Stop             node "$CLAUDE_PROJECT_DIR/scripts/hooks/toc-checkpoint.mjs"
LOCAL 2
  SessionStart     jq -n --rawfile reg /home/codespace/.claude/projects/-workspaces-karant/memory/seat-casting.md …
  UserPromptSubmit /home/codespace/.claude/clarity-gate/hook.sh
```

A finding the brief did not contain: **neither local hook is machine-specific
because of the machine. Both are machine-specific because their payload lives
outside the repository** — one reads a memory file under
`~/.claude/projects/…/memory/`, the other executes a script under
`~/.claude/clarity-gate/`. The *registration* is portable; the *thing registered*
is not in the clone. If `clarity-gate/hook.sh` and the seat registry were repo
files (or materialised from the mind store into the repo's own ignored space),
both hooks would move to the tracked file and the local file would be empty.

That reframes the sync question. The gap is not "settings cannot be synced" — the
tracked file already syncs perfectly, through git, to every clone and every cloud
session. The gap is that two hook *dependencies* live in a directory git does not
reach.

---

## 2 · The general toolbox — how people keep config in step across machines

Seven approaches, each read against its own documentation. The question asked of
each is **not** "how does it sync" — every one of them syncs with git or with a
push — but **"how does it express a value that differs per machine"**, because
that is the crux in this repo, and **"can it fail when the local file no longer
matches"**, because that is the property this repo actually wants.

All URLs accessed 2026-09-21.

### 2.1 The comparison, first

| | per-machine mechanism | materialised as | fails on drift? | licence |
|---|---|---|---|---|
| chezmoi | templates + `.chezmoi.hostname`, `.chezmoidata` | **real file** (a template is never symlinked) | **yes — `chezmoi verify`, exit 1** | MIT |
| yadm | `##hostname.x` alternate-file suffixes + templates | real file (alternates: symlink) | no — `git status` passthrough, exits 0 either way | GPL-3.0 |
| GNU Stow | **none documented at all** | symlink | no — `-n/--simulate` only, no exit contract | GPL-3.0 |
| dotbot | **none beyond a per-link shell `if:`** | symlink | no — `--dry-run` prints, exit code undocumented | MIT |
| home-manager | separate `homeConfigurations.<name>` + Nix conditionals | symlink into the Nix store | **no** — `build` checks the config, not the disk | MIT |
| Ansible | `host_vars/` · `group_vars/` + Jinja2 | real file | reports via `--check --diff`; **exit code undocumented** | GPL-3.0 |
| bare git repo + bootstrap | none | real file | `git diff --exit-code` exists, undocumented as such | GPL-2.0 (not re-verified in this pass) |

Licences are recorded as facts, not used as a filter.

### 2.2 chezmoi — the only tool in the set with a documented failing drift check

<https://www.chezmoi.io/user-guide/manage-machine-to-machine-differences/> states
the per-machine problem as the tool's purpose:

> The primary goal of chezmoi is to manage configuration files across multiple
> machines… chezmoi achieves this functionality by using `text/template` for the
> source state where needed.

with the hostname conditional given verbatim:

```
{{- if eq .chezmoi.hostname "work-laptop" }}
# this will only be included in ~/.bashrc on work-laptop
{{- end }}
```

<https://www.chezmoi.io/reference/templates/variables/> defines `.chezmoi.hostname`
("The hostname of the machine chezmoi is running on, up to the first `.`"),
`.chezmoi.os`, `.chezmoi.arch`, `.chezmoi.username`, `.chezmoi.fqdnHostname`,
`.chezmoi.homeDir`. Shared data goes in `.chezmoidata/` or a `[data]` block in
`~/.config/chezmoi/chezmoi.$FORMAT`.

Materialisation, from <https://www.chezmoi.io/reference/target-types/>:

> By default, chezmoi will create regular files and directories.

Symlink mode is opt-in, and — the detail that matters — carries an exclusion:

> `chezmoi apply` will make dotfiles symlinks to files in the source directory if
> the target is a regular file and is not encrypted, executable, private, or a
> template.

So a machine-specific file is always a real file, in every mode. A settings file
that a tool must read at startup is therefore always a real file under chezmoi.

The drift check, from <https://www.chezmoi.io/reference/commands/verify/>:

> Verify that all *target*s match their target state.

> chezmoi exits with code 0 (success) if all targets match their target state, or
> 1 (failure) otherwise.

That is the exact property §4 is asking about, and chezmoi is the only tool here
whose own documentation promises it. `chezmoi status` gives the git-status-shaped
report ("Print the status of the files and scripts managed by chezmoi in a format
similar to `git status`") with no documented exit code, and the global `-n,
--dry-run` flag "sets dry run mode. In dry run mode, the destination directory is
never modified."

Licence: MIT (`github.com/twpayne/chezmoi` `LICENSE` — "The MIT License (MIT)
Copyright (c) 2018 Tom Payne").

### 2.3 yadm — alternates, with a scoring rule worth knowing

<https://yadm.io/docs/alternates> defines the suffix form
`##<condition>[,<condition>,…]`, each condition an attribute/value pair separated
by a period and compared case-insensitively. The attributes are `os`/`o`,
`hostname`/`h`, `user`/`u`, `class`/`c`, `distro`/`d`, `arch`/`a`, `template`/`t`,
`default`; a `~` prefix negates. The precedence rule is explicit:

> A template is always scored higher than any symlink condition. The number of
> conditions is the next largest factor in scoring. Files with more conditions
> will always be favored.

The repository lives at `$HOME/.local/share/yadm/repo.git` with `$HOME` as the
work-tree, so tracked files are real files in place — "You don't have to move your
dotfiles, or have them symlinked from another location"
(<https://yadm.io/docs/overview>). Alternates are the exception: yadm "will
automatically create a symbolic link" to the best-scoring version, and `yadm alt`
does it on demand.

Drift check: **none of its own.** The man page says "Any command not internally
handled by yadm is passed through to git(1)", so `yadm status` is git's status
over `$HOME` — a genuine comparison, because the files are real and directly
tracked, but `git status` exits 0 whether or not anything is modified. **yadm has
no command that fails on drift.**

Licence: GPL-3.0.

### 2.4 GNU Stow — no per-machine story exists in the manual

<https://www.gnu.org/software/stow/manual/stow.html>:

> GNU Stow is a symlink farm manager which takes distinct sets of software and/or
> data located in separate directories on the filesystem, and makes them all
> appear to be installed in a single directory tree.

The manual covers `.stowrc`, multiple stow directories and per-package ignore
lists, and contains **no per-host mechanism, no templating, no conditionals and
no host variables**. The only available idiom is one package directory per
machine, selected by hand at `stow` time — and the manual does not present that as
a pattern. `-n`/`--no`/`--simulate` performs a dry run without modifying the
filesystem; no exit code is documented for it. Because targets are symlinks,
content drift is impossible, but a symlink someone replaced with a real file
surfaces only as a conflict at the next `stow`, never as a standing check.

Licence: GPL-3.0.

### 2.5 dotbot — a shell test is the whole conditional vocabulary

`github.com/anishathalye/dotbot` README: the config is YAML/JSON with `link`,
`create`, `shell`, `clean`, `defaults`. The README does not address machine-specific
configuration; the nearest thing is per-link:

> `if`: Execute this in your `$SHELL` and only link if it is successful.

Bootstrap shape:

> Dotbot makes installing your dotfiles as easy as `git clone $url && cd dotfiles && ./install`.

Dry run:

> You can call `./install --dry-run`, and Dotbot will explain what it *would* do,
> without actually making any changes.

Idempotency is framed as advice to the user, not a guarantee of the tool:
"Ideally, bootstrap configurations should be idempotent." No exit-code contract for
`--dry-run` is documented. Licence: MIT.

### 2.6 home-manager — the strongest materialisation, the weakest drift check

Per-machine difference is expressed by separate named configurations —
`homeConfigurations.<name> = home-manager.lib.homeManagerConfiguration { … }` — and
by conditionals in the Nix language itself. There is no hostname variable in the
chezmoi/yadm sense; the mechanism *is* the language.

Materialisation is symlinks into the Nix store, on `home-manager switch` ("The
`home-manager switch` command performs a combined build and activation",
<https://nix-community.github.io/home-manager/usage.html>). Collision handling is
documented and conservative — "the activation will terminate before changing
anything on your computer", with a standalone install instead moving a colliding
`~/.config/git/config` to `…config.backup`; `force = true` "can silently delete
local changes". `config.lib.file.mkOutOfStoreSymlink` is the documented escape
hatch for a file that must stay mutable.

Drift check: **no.** The build step is a type check on the source —

> The build step also checks that the configuration is valid and it will fail with
> an error if you, for example, assign a value to an option that does not exist or
> assign a value of the wrong type.

— not a comparison against the deployed home directory. Content cannot drift
because targets are store symlinks, but a link replaced by a real file is reported
by no documented command. Recovery is by generation, not by verification:
`home-manager switch --rollback`, `home-manager generations`. Licence: MIT.

### 2.7 Ansible — the right per-host model, an undocumented verdict

<https://docs.ansible.com/ansible/latest/inventory_guide/intro_inventory.html>:

> You can easily assign a variable to a single host and then use that variable
> later in playbooks.

> The `host_group_vars` plugin loads host and group variable files by searching
> paths relative to the inventory source or the playbook file

at `/etc/ansible/group_vars/[groupname]` and `/etc/ansible/host_vars/[hostname]`,
and "You can also create *directories* named after your groups or hosts. Ansible
reads all the files in these directories in lexicographical order." Templating is
Jinja2 over those variables. Files are real; nothing changes until a human runs
`ansible-playbook` (push model, no daemon in core).

Check mode:

> In check mode, Ansible runs without making any changes on remote systems.

> `-C, --check`: don't make any changes; instead, try to predict some of the
> changes that may occur

> `-D, --diff`: when changing (small) files and templates, show the differences in
> those files; works great with –check

With a documented caveat: check mode "will not generate output for tasks that use
conditionals based on registered variables."

**`ansible-playbook`'s exit codes could not be established from a primary source** —
neither the CLI page nor the docs search turns up an exit-status table. So there
is no primary-source guarantee that `--check` exits non-zero on drift, and
anything needing a red build would have to derive it (`failed_when`, parsing the
play recap) with no documented support for that either. Licence: GPL-3.0.

### 2.8 Bare git repo plus bootstrap — a folk pattern with no owner

**No primary source describes this pattern.** Git's documentation establishes only
the mechanism it is assembled from (<https://git-scm.com/docs/git>):

> Specifying the location of the ".git" directory using this option (or `GIT_DIR`
> environment variable) turns off the repository discovery that tries to find a
> directory with ".git" subdirectory… and tells Git that you are at the top level
> of the working tree. If you are not at the top-level directory of the working
> tree, you should tell Git where the top-level of the working tree is, with the
> `--work-tree=<path>` option

Per-machine values: none — no templating, no host conditionals. Difference can
only be a branch or logic in the bootstrap script, and no git document frames
either as supported. Drift: `git status`/`git diff` are real comparisons but exit
0 regardless; `git diff --exit-code` does fail, though no git document presents it
as a config-drift check. Recorded as the honest shape of the most-used approach:
**it is the one with no documentation and no verdict.**

### 2.9 The "runs before the tool" candidates

**chezmoi's own bootstrap.** `chezmoi init <user> --apply` — "Setup the source
directory, generate the config file, and optionally update the destination
directory to match the target state", with `--apply` meaning "Run `chezmoi apply`
after checking out the repo and creating the config file". Freshness afterwards is
`chezmoi update` — "Pull changes from the source repo and apply any changes",
which runs `git pull --autostash --rebase` then applies, with `--apply` true by
default. **Staleness: a remote change takes effect only when a human runs it.
There is no polling and no watcher**, and `--refresh-externals` does not help —
that flag controls chezmoi's cache of *external downloads*, not the source repo.
**chezmoi's own docs describe no shell-profile, cron, systemd-timer or git-hook
integration**; the only automation documented is auto-commit/auto-push of the
source state, which is the opposite direction. Recorded as an absence in the
documentation, not as a claim that it cannot be done.

**systemd path units.** From the `systemd.path(5)` man page (read at man7.org —
flagged: upstream freedesktop.org returned 403, so this is a mirror render of the
primary text, not the primary host). `PathExists=` "watch the mere existence of a
file or directory"; `PathChanged=` "watch a file or directory and activate the
configured unit whenever it changes. It is not activated on every write… but… if
the file which was open for writing gets closed"; `PathModified=` "is
additionally… activated also on simple writes". The limitation is load-bearing
here:

> path units use the inotify(7) API to monitor file systems. Due to that, it
> suffers by the same limitations as inotify, and for example cannot be used to
> monitor files or directories changed… on remote NFS file systems.

**A path unit reacts to a local write. It cannot notice that a remote canonical
copy moved** — something must still pull. For a remote source the relevant unit is
a timer, which polls; the path unit only closes the loop after the pull landed.

**direnv** (<https://direnv.net/>, MIT):

> Before each prompt, direnv checks for the existence of a `.envrc` file (and
> optionally a `.env` file) in the current and parent directories.

It is a *per-prompt* hook, not a per-launch one, so a tool started from a script,
an editor, or an already-drawn prompt gets whatever direnv last set. And it
manipulates environment variables only — **its documentation describes no
mechanism for materialising a file, and nothing about fetching from a remote.**
Using it for file sync would be off-label against its own docs.

**git hooks** (<https://git-scm.com/docs/githooks>):

> **post-merge** — This hook is invoked by git-merge, which happens when a `git`
> `pull` is done on a local repository… This hook cannot affect the outcome of
> `git` `merge` and is not executed, if the merge failed due to conflicts.

> **post-checkout** — This hook is invoked when a git-checkout or git-switch is run
> after having updated the worktree… It is also run after git-clone, unless the
> `--no-checkout` (`-n`) option is used.

and the centralisation knob, from git's `core.adoc`:

> By default Git will look for your hooks in the `$GIT_DIR/hooks` directory. Set
> this to different path, e.g. `/etc/git/hooks`, and Git will try to find your
> hooks in that directory… This configuration variable is useful in cases where
> you'd like to centrally configure your Git hooks instead of configuring them on
> a per-repository basis

Staleness: `post-merge` fires on a *successful* pull and never before, with two
documented holes — **a conflicted merge skips the hook entirely, and a bare `git
fetch` triggers neither hook.** `post-checkout` does fire after `git clone`, which
is what makes it usable as a bootstrap trigger.

---

## 3 · The sub-problem — a file that must exist before the tool reads it

Five shapes are available here. Each is listed with what the primary source says
about **when a remote change takes effect**, because that is the only axis on
which they genuinely differ.

| Shape | Where it runs | A remote change takes effect… | Primary source |
|---|---|---|---|
| Vendor fetch (`server-managed settings`) | inside Claude Code | at startup, and on an hourly poll of a running session | server-managed-settings |
| Vendor helper (`policyHelper`) | inside Claude Code, as a subprocess at startup | at next launch, or on `policyHelper.refreshIntervalMs` | managed-settings, settings-reference |
| Commit + `git pull` (what this repo does now) | the developer's hands | when someone pulls; hooks then reload without restart (§1.2) | settings (§1.2), cloud-environments |
| Plugin install + auto-update | inside Claude Code, after session start | after a random delay of up to ten minutes, then on `/reload-plugins` or next launch | discover-plugins |
| Materialise, then `--settings <path>` | a wrapper around `claude` | on the next launch through that wrapper only | `claude --help` (measured on 2.1.237) |

**A finding worth stating plainly.** §1.2 says hooks reload without a restart, so
the classic objection to a materialise step — "the config must be on disk before
the tool starts, so a fetch is always one session late" — is weaker for Claude
Code than for most tools. A materialise step that lands after startup is picked
up by the file watcher within the same session. **Unverified**: I did not observe
the watcher pick up a newly written hook; the claim rests on the documentation
sentence quoted in §1.2, not on a probe. Anyone building on this should break it
on purpose and watch it take effect before believing it.

**What none of these shapes give you.** Every one of them is
eventually-consistent except the two vendor mechanisms with `forceRemoteSettingsRefresh`
set. A materialise step alone answers "how does the file get here", never "is the
file here correct right now" — which is §4.

---

## 4 · Drift check — who can actually fail

This is the property the question is really about, and the answer across the whole
toolbox is thin.

**One tool in the set has a documented failing verdict.** `chezmoi verify` —
"chezmoi exits with code 0 (success) if all targets match their target state, or 1
(failure) otherwise." Everything else either prints a report and exits 0
(`yadm status`, `git status`, dotbot `--dry-run`, stow `--simulate`), checks the
*source* rather than the disk (`home-manager build`), or has an exit-code contract
that its own documentation never states (`ansible-playbook --check --diff`).

**Inside Claude Code there is exactly one drift-adjacent affordance, and it
observes rather than enforces.** The `ConfigChange` hook fires "When a
configuration file changes during a session", matching on the source
(`user_settings`, `project_settings`, `local_settings`, `policy_settings`,
`skills`). It does not fire for server-managed settings arriving or refreshing,
nor for an MDM or registry change, and "a hook can't block a `policy_settings`
change". The two vendor mechanisms that *do* enforce freshness enforce it at
startup only: `forceRemoteSettingsRefresh` blocks the CLI "until remote settings
are freshly fetched" and exits if the fetch fails.

**This repo already has the strongest drift check in the comparison, and it is
home-made.** `scripts/guards/rules/hook-placement.mjs` runs inside
`npm run guards`, compares the two files against a rule, and exits non-zero with a
named reason. It is a `chezmoi verify` for the one property that matters here —
except that it checks *placement*, not *content*: it can say "this portable hook
is in the wrong file", and it cannot say "this file no longer matches the
canonical copy", because in this repo the tracked file **is** the canonical copy.

That is the finding underneath the whole question. Introducing a cloud canonical
copy would *create* the drift problem this repo does not currently have, and would
then need a check to close it. Git already provides both halves: the canonical
copy and, through a clean/dirty working tree, the drift verdict.

---

## 5 · What this means for this repo

**The tracked file is not the weak part of the system; it is the part that works.**
Anthropic's own instruction for reaching every surface is "To make your own
configuration available in cloud sessions, commit it to the repo", and the 7
tracked hooks already satisfy it — they reach every clone, every worktree, and
every cloud, desktop and mobile-started session, with no install step, no
marketplace, no plan tier and no approval dialog. Every remote mechanism surveyed
here is *worse* on at least one of those axes.

**The actual gap is §1.9: two hooks whose payloads live outside the clone.** Both
local registrations are portable in form; what is not portable is
`~/.claude/clarity-gate/hook.sh` and the seat-casting memory file. Moving those
two payloads into the repo (or materialising them from `s3://karant-mind` into an
ignored path under the repo, with the guard extended to assert their presence)
empties `settings.local.json` and removes the split entirely. That is a smaller
change than any sync tool, and it is the one that makes the existing guard
sufficient.

**If a cloud canonical copy is still wanted, the ranked options are:**

1. **A project-scope `@skills-dir` plugin in this repo** (§1.8) — hooks arrive with
   `git pull`, load on the next session after workspace trust, no install step, no
   marketplace. Costs: monitors do not load at project scope, and the plugin is
   missed entirely when `claude` is launched from a subdirectory.
2. **A private marketplace plugin** declared in tracked
   `extraKnownMarketplaces` + `enabledPlugins` (§1.6) — versioned, auto-updatable,
   `${CLAUDE_PLUGIN_ROOT}`-portable. Costs: one manual `claude plugin install` per
   machine on first run, and a randomised up-to-ten-minute update delay.
3. **Server-managed settings** (§1.4) — the only mechanism that is literally what
   Anak described. Costs: Team/Enterprise plan, organization-wide scope with no
   per-group targeting, top-of-stack unopposability, and a security approval
   dialog per developer for every hook change.
4. **A `policyHelper` reading the mind store** (§1.5) — Anak's design, sanctioned,
   with a refresh interval. Costs: still requires `/etc/claude-code/managed-settings.json`
   on each machine to declare it, and everything it emits is unopposable policy.
5. **chezmoi** (§2.2) — the only *general* tool that both templates per host and
   fails on drift. Costs: a second source of truth for files git already tracks,
   and a `chezmoi update` that nothing triggers automatically.

**The recommendation, stated as a recommendation and not as a finding.** Do not
add a sync tool. Close the §1.9 gap by bringing the two hook payloads into the
repository, and extend `hook-placement.mjs` from a placement check to a
*reachability* check — every command a tracked hook names must resolve to a file
in the clone. That converts the question "are my settings synced?" into the
question git already answers, and converts the answer into something that fails a
command rather than being remembered.

---

## What I could not establish

- **Whether this account holds a Claude for Teams or Enterprise plan**, and whether
  Anak holds Owner or Primary Owner. Server-managed settings (§1.4) require both,
  and I did not check — that would mean reaching an admin console. Until it is
  checked, §1.4 is a described mechanism, not an available one.
- **Whether the settings file watcher actually picks up a newly written hook
  mid-session.** §1.2 rests on one documentation sentence. No probe was run. This
  is the claim most worth breaking on purpose before anything is built on it.
- **Whether a project-scope `@skills-dir` plugin's hooks load on v2.1.237.** The
  reference describes the feature and `claude plugin init` exists locally, but I
  neither created such a plugin nor observed a hook of one fire. §1.8's cost list
  is read off the documentation, not measured.
- **The completeness of the §1.3 negative.** I read the settings-reference *index*
  (key, description, scope) and the documentation index at `llms.txt`, not all
  ~300 individual key entries. No import/extends/URL key was found; I cannot say
  none exists.
- **`ansible-playbook`'s exit codes.** No primary source found. Consequently: no
  guarantee that `--check` fails on drift.
- **dotbot's `--dry-run` exit code**, and **yadm's exact auto-alt trigger events**
  (the man page says only that links are created "automatically by default" and
  never enumerates pull/checkout/merge/clone).
- **git's licence text**, cited as GPL-2.0 from general knowledge; `COPYING` was
  not fetched in this pass.
- **`systemd.path(5)` was read at man7.org**, because freedesktop.org returned 403.
  A faithful mirror of the primary text, but not the primary host.
- **Whether any of the five §5 options has been tried by anyone on a repo shaped
  like this one.** Nothing here is evidence about outcomes; it is evidence about
  what the documentation promises.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
