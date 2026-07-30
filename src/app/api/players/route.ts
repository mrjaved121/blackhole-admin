import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { getPlayersRepository } from "@/lib/repositories";
import type { NewPlayerInput, PlayerStatus } from "@/lib/types";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") ?? undefined;
  const status = (searchParams.get("status") as PlayerStatus | null) ?? undefined;
  const page = Number(searchParams.get("page") ?? 1);
  const pageSize = Number(searchParams.get("pageSize") ?? 20);

  const result = await getPlayersRepository().list({ search, status, page, pageSize });
  return NextResponse.json(result);
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  const displayName = typeof body?.displayName === "string" ? body.displayName.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const country = typeof body?.country === "string" && body.country.trim() ? body.country.trim() : undefined;
  const creditBalance = typeof body?.creditBalance === "number" ? body.creditBalance : undefined;

  if (!displayName) {
    return NextResponse.json({ error: "displayName is required." }, { status: 400 });
  }
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "A valid email is required." }, { status: 400 });
  }
  if (creditBalance !== undefined && (!Number.isFinite(creditBalance) || creditBalance < 0)) {
    return NextResponse.json({ error: "creditBalance must be a non-negative number." }, { status: 400 });
  }

  const input: NewPlayerInput = { displayName, email, country, creditBalance };
  try {
    const player = await getPlayersRepository().create(input);
    return NextResponse.json({ player }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create player.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
