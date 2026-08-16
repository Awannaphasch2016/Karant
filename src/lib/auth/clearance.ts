/**
 * The role ladder, named once.
 *
 * MIRRORS `role_rank()` in `supabase/migrations/0003_roles.sql`, which is the
 * source of truth — the database decides, this is only for deciding what to
 * *render*. Every server-side refusal is an RLS policy; nothing here grants
 * anything.
 *
 * 0003 spaces the ranks by 10 specifically so a role can be inserted between two
 * existing ones without renumbering, and its comment says the point of a single
 * `role_rank()` is that "you change ONE number and not a single policy breaks".
 * Bare `>= 30` scattered through TSX defeats exactly that: five call sites, none
 * of them findable by searching for `manager`.
 *
 * PREFER THE BOOLEANS `karant_whoami()` ALREADY RETURNS. It computes
 * `can_answer_asks`, `can_see_costs`, `can_see_commercial`, `can_approve_risky`
 * and `can_manage_people` from `role_rank()` server-side, so using them means
 * the threshold lives in exactly one place. Reach for the constants below only
 * where whoami exposes no equivalent — today that is project creation and
 * whole-org project visibility, both of which are `karant_clearance >= 30` in a
 * policy but have no boolean of their own.
 */
export const CLEARANCE = {
  JUNIOR: 10,
  SENIOR: 20,
  MANAGER: 30,
  ADMIN: 40,
  OWNER: 50,
} as const;

export type Clearance = (typeof CLEARANCE)[keyof typeof CLEARANCE];

/** The `role` values allowed by `org_members.role`'s CHECK constraint. */
export type RoleValue = "junior" | "senior" | "manager" | "admin" | "owner";

/**
 * The ladder, ordered low to high, for rendering a role picker.
 *
 * `value` and `rank` mirror `role_rank()`; `labelKey` is presentation and exists
 * nowhere in the database. Derived from CLEARANCE above rather than restated,
 * so the numbers cannot drift from each other — they can still drift from the
 * SQL, which is why both this file and `0003_roles.sql` say the SQL wins.
 *
 * A KEY, NOT A LABEL. `value` is what Postgres stores and never moves; the word
 * a person reads for it is interface, and the interface has two languages. This
 * module is imported by both server and client components, so it may not reach
 * for a translator itself — each render site resolves the key with the `t` it
 * already has.
 */
export const ROLE_LADDER: ReadonlyArray<{
  value: RoleValue;
  labelKey: string;
  rank: number;
}> = [
  { value: "junior", labelKey: "roles.junior", rank: CLEARANCE.JUNIOR },
  { value: "senior", labelKey: "roles.senior", rank: CLEARANCE.SENIOR },
  { value: "manager", labelKey: "roles.manager", rank: CLEARANCE.MANAGER },
  { value: "admin", labelKey: "roles.admin", rank: CLEARANCE.ADMIN },
  { value: "owner", labelKey: "roles.owner", rank: CLEARANCE.OWNER },
];

/** The ladder entry for a stored `role` value, or undefined if it is unknown. */
export const roleEntry = (value: string) => ROLE_LADDER.find((r) => r.value === value);

/**
 * May this user create a project?
 *
 * Mirrors `create policy ins on projects ... with check (karant_clearance(org_id) >= 30)`
 * in 0003. Presentation only: a senior who calls the server action anyway is
 * refused by Postgres with 42501, which `createProject` reports.
 */
export const canCreateProject = (clearance: number): boolean =>
  clearance >= CLEARANCE.MANAGER;

/**
 * May this user open a Software Factory gate?
 *
 * Mirrors `run_gates_ins` in 0047, whose `with check` requires
 * `karant_clearance(org_id) >= 20` alongside `opened_by = auth.uid()`, a
 * visible run, and `factory_is_open(org_id)`.
 *
 * Presentation only, and the gap between this and the policy is deliberate:
 * this knows one of the four conditions. A senior who presses while the factory
 * is closed, or an agent that calls the action directly, is refused by Postgres
 * — and the cage on `run_gates` has no escape clause, which is the whole reason
 * the gate is not a column on `runs`.
 */
export const canOpenGate = (clearance: number): boolean =>
  clearance >= CLEARANCE.SENIOR;

/**
 * Does this user see every project in the org, or only assigned ones?
 *
 * Mirrors the `role_rank(m.role) >= 30` branch of `visible_project_ids()`.
 * Used to label what the list is showing, never to filter it — the filtering
 * already happened in the database.
 */
export const seesWholeOrg = (clearance: number): boolean =>
  clearance >= CLEARANCE.MANAGER;
