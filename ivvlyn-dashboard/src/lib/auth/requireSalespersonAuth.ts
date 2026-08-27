import { redirect } from "next/navigation";
import { getUserWithProfile, type AuthUserWithProfile } from "@/lib/auth/getUser";

export type SalespersonAuth = AuthUserWithProfile & { clientId: string };

export async function requireSalespersonAuth(): Promise<SalespersonAuth> {
  const auth = await getUserWithProfile();
  if (!auth?.clientId || auth.role !== "salesperson") redirect("/login");
  return { ...auth, clientId: auth.clientId };
}

