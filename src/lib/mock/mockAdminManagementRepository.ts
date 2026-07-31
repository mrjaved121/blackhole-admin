import { randomUUID } from "crypto";
import { mockLatency } from "@/lib/mock/delay";
import { DEMO_ADMIN_EMAIL } from "@/lib/mock/mockAuthRepository";
import type { AdminManagementRepository } from "@/lib/repositories/types";
import type { AdminAccountEntry } from "@/lib/types";

// Module-level singleton, same "resets on restart" tradeoff as the rest of
// the mock data layer. Seeded with the demo login itself so the Admins
// page isn't empty out of the box.
const admins: AdminAccountEntry[] = [
  {
    userId: "mock-superadmin",
    email: DEMO_ADMIN_EMAIL,
    name: "Demo Superadmin",
    role: "superadmin",
    createdAt: new Date().toISOString(),
  },
];

export const mockAdminManagementRepository: AdminManagementRepository = {
  async list() {
    await mockLatency();
    return [...admins];
  },

  async invite({ email, name, role }) {
    await mockLatency();
    if (admins.some((a) => a.email.toLowerCase() === email.toLowerCase())) {
      throw new Error(`An admin with email ${email} already exists`);
    }
    const entry: AdminAccountEntry = { userId: randomUUID(), email, name, role, createdAt: new Date().toISOString() };
    admins.push(entry);
    return entry;
  },

  async updateRole(userId, role) {
    await mockLatency();
    const admin = admins.find((a) => a.userId === userId);
    if (!admin) throw new Error(`Admin ${userId} not found`);
    admin.role = role;
    return admin;
  },

  async remove(userId) {
    await mockLatency();
    const index = admins.findIndex((a) => a.userId === userId);
    if (index === -1) throw new Error(`Admin ${userId} not found`);
    admins.splice(index, 1);
  },
};
