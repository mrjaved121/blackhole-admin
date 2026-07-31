import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { getAuditLogRepository } from "@/lib/repositories";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = new URL(request.url);
  const targetType = searchParams.get("targetType") ?? undefined;
  const action = searchParams.get("action") ?? undefined;
  const page = Number(searchParams.get("page") ?? 1);
  const pageSize = Number(searchParams.get("pageSize") ?? 20);

  const result = await getAuditLogRepository().list({ targetType, action, page, pageSize });
  return NextResponse.json(result);
}
