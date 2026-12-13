"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Only a superadmin gets past requireAdmin(). The same rules are enforced again
// in the database (the two functions and a trigger on profiles).
async function setRole(form: FormData, rpc: "admin_set_admin" | "admin_set_superadmin") {
  const { supabase, user } = await requireAdmin();
  const userId = String(form.get("user_id") ?? "");
  const value = form.get("value") === "true";

  if (!UUID.test(userId)) redirect("/users?error=" + encodeURIComponent("Unknown user."));
  if (userId === user.id) {
    redirect("/users?error=" + encodeURIComponent("You can't change your own access."));
  }

  const { error } = await supabase.rpc(rpc, { p_user_id: userId, p_value: value });
  if (error) redirect("/users?error=" + encodeURIComponent(error.message));

  revalidatePath("/users");
  const role = rpc === "admin_set_admin" ? "Admin" : "Superadmin";
  redirect("/users?done=" + encodeURIComponent(`${role} ${value ? "given" : "removed"}.`));
}

export async function setAdmin(form: FormData) {
  await setRole(form, "admin_set_admin");
}

export async function setSuperadmin(form: FormData) {
  await setRole(form, "admin_set_superadmin");
}
