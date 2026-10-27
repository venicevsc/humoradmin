"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSuperadmin } from "@/lib/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Grant or revoke regular admin. Only the superadmin may do this; the check is
// repeated in the database (admin_set_admin and a trigger on profiles).
export async function setAdmin(form: FormData) {
  const { supabase, user } = await requireSuperadmin();
  const userId = String(form.get("user_id") ?? "");
  const value = form.get("value") === "true";

  if (!UUID.test(userId)) redirect("/users?error=" + encodeURIComponent("Unknown user."));
  if (userId === user.id) {
    redirect("/users?error=" + encodeURIComponent("You can't change your own access."));
  }

  const { error } = await supabase.rpc("admin_set_admin", { p_user_id: userId, p_value: value });
  if (error) redirect("/users?error=" + encodeURIComponent(error.message));

  revalidatePath("/users");
  redirect(`/users?${value ? "granted" : "revoked"}=1`);
}
