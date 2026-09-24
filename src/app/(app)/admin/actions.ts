"use server";

/**
 * Cookie-context bindings for the permission dashboard.
 *
 * The operations live in `src/lib/admin/members.ts` now — this file only binds
 * them (docs/adr/0006-one-door.md). The components keep calling server actions
 * with the same names and shapes; `app/api/v1/admin/` binds the same module to
 * a bearer token. Nothing may be added here beyond calling `buildCtx({ kind: "cookie" })`: logic
 * in a wrapper exists for the browser and silently not for the API. The design
 * commentary — why there is no clearance check, why a status comes back as a
 * code, why a manager may not approve a join — moved with the code.
 */

import { buildCtx } from "@/lib/api/ctx";
import * as members from "@/lib/admin/members";

// one-door: src/lib/admin/members.ts

type Result = members.Result;

export async function changeRole(userId: string, role: string): Promise<Result> {
  return members.changeRole(await buildCtx({ kind: "cookie" }), userId, role);
}

/* #169 — additional roles. Thin by the rule: build the ctx, call the module. */
export async function addMemberRole(userId: string, role: string): Promise<Result> {
  return members.addMemberRole(await buildCtx({ kind: "cookie" }), userId, role);
}

export async function removeMemberRole(userId: string, role: string): Promise<Result> {
  return members.removeMemberRole(await buildCtx({ kind: "cookie" }), userId, role);
}

/* 0087 — remove a person. The permission is 0004's; only the button is new. */
export async function removeMember(userId: string): Promise<Result> {
  return members.removeMember(await buildCtx({ kind: "cookie" }), userId);
}

/* 0083 — owner-only. Thin by the rule. */
export async function setOrgVisibility(visibility: string): Promise<Result> {
  return members.setOrgVisibility(await buildCtx({ kind: "cookie" }), visibility);
}

export async function setProjectAssignment(
  userId: string,
  projectId: string,
  assigned: boolean,
): Promise<Result> {
  return members.setProjectAssignment(await buildCtx({ kind: "cookie" }), userId, projectId, assigned);
}

export async function addMemberByEmail(
  orgId: string,
  email: string,
  role: string,
): Promise<Result> {
  return members.addMemberByEmail(await buildCtx({ kind: "cookie" }), orgId, email, role);
}

export async function decideJoinRequest(
  requestId: string,
  approve: boolean,
  role: string,
  email: string,
): Promise<Result> {
  return members.decideJoinRequest(await buildCtx({ kind: "cookie" }), requestId, approve, role, email);
}

// one-door: src/lib/admin/permissions.ts
import * as permissions from "@/lib/admin/permissions";

export async function savePermissions(
  orgId: string,
  changes: permissions.Change[],
): Promise<permissions.Result> {
  return permissions.savePermissions(await buildCtx({ kind: "cookie" }), orgId, changes);
}

export async function addRole(orgId: string, label: string): Promise<permissions.Result> {
  return permissions.addRole(await buildCtx({ kind: "cookie" }), orgId, label);
}
