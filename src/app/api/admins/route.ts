import { NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/auth/requireAdmin";
import { logAdminAction } from "@/lib/auditLog";
import { getAdminManagementRepository } from "@/lib/repositories";
import type { AdminRole } from "@/lib/types";

const VALID_ROLES: AdminRole[] = ["superadmin", "admin", "analyst"];

export async function GET() {
  const auth = await requireSuperadmin();
  if (auth instanceof NextResponse) return auth;

  const admins = await getAdminManagementRepository().list();
  return NextResponse.json({ admins });
}

export async function POST(request: Request) {
  const auth = await requireSuperadmin();
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const role = VALID_ROLES.includes(body?.role) ? (body.role as AdminRole) : undefined;
  const password = typeof body?.password === "string" ? body.password : "";

  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "A valid email is required." }, { status: 400 });
  }
  if (!name) return NextResponse.json({ error: "Name is required." }, { status: 400 });
  if (!role) return NextResponse.json({ error: "A valid role is required." }, { status: 400 });
  if (password.length < 6) {
    return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
  }

  try {
    const admin = await getAdminManagementRepository().invite({ email, name, role, password });

    void logAdminAction(auth, "admin.invited", "admin_profile", admin.userId, { email, name, role });

    return NextResponse.json({ admin }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create admin account.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
