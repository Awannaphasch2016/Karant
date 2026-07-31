import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Project assignments for one member, used by the admin screen's picker.
 *
 * No clearance check here on purpose: org_member_projects() is SECURITY DEFINER
 * and gates on can_manage_permissions() inside its own body. A manager or a
 * junior calling this endpoint directly gets [] — not a 403, because a
 * distinguishable error would confirm the org's shape to someone probing it.
 */
export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("user");
  if (!userId) {
    return NextResponse.json({ error: "missing user" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("org_member_projects", { p_user_id: userId });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json(data ?? []);
}
