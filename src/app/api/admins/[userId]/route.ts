import { NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/auth/requireAdmin";
import { logAdminAction } from "@/lib/auditLog";
import { getAdminManagementRepository } from "@/lib/repositories";
import type { AdminRole } from "@/lib/types";

const VALID_ROLES: AdminRole[] = ["superadmin", "admin", "analyst"];

/**
 * True if demoting/removing `userId` (currently a superadmin) would leave
 * zero superadmins — the one state this API refuses to produce, since
 * nothing else in the dashboard can re-grant superadmin once it's gone.
 */
async function wouldRemoveLastSuperadmin(userId: string): Promise<boolean> {
  const admins = await getAdminManagementRepository().list();
  const target = admins.find((a) => a.userId === userId);
  if (target?.role !== "superadmin") return false;
  return admins.filter((a) => a.role === "superadmin").length <= 1;
}

export async function PATCH(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const auth = await requireSuperadmin();
  if (auth instanceof NextResponse) return auth;

  const { userId } = await params;
  const body = await request.json().catch(() => null);
  const role = VALID_ROLES.includes(body?.role) ? (body.role as AdminRole) : undefined;
  if (!role) return NextResponse.json({ error: "A valid role is required." }, { status: 400 });

  if (role !== "superadmin" && (await wouldRemoveLastSuperadmin(userId))) {
    return NextResponse.json({ error: "Can't demote the last remaining superadmin." }, { status: 400 });
  }

  try {
    const admin = await getAdminManagementRepository().updateRole(userId, role);

    void logAdminAction(auth, "admin.role_changed", "admin_profile", userId, { role });

    return NextResponse.json({ admin });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update role.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const auth = await requireSuperadmin();
  if (auth instanceof NextResponse) return auth;

  const { userId } = await params;

  if (userId === auth.id) {
    return NextResponse.json({ error: "You can't remove your own admin access." }, { status: 400 });
  }
  if (await wouldRemoveLastSuperadmin(userId)) {
    return NextResponse.json({ error: "Can't remove the last remaining superadmin." }, { status: 400 });
  }

  try {
    await getAdminManagementRepository().remove(userId);

    void logAdminAction(auth, "admin.removed", "admin_profile", userId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to remove admin.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
