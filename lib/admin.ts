import { cache } from "react";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Every page and server action calls this. The proxy already blocks
// non-admins, but server actions are reachable by direct POST, and RLS is
// the last line behind both. Two tiers get in: regular admins (is_admin) and
// the superadmin (is_superadmin, the only one who can grant or revoke admin).
export const requireAdmin = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin, is_superadmin")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_admin && !profile?.is_superadmin) redirect("/denied");

  return { supabase, user, isSuperadmin: Boolean(profile.is_superadmin) };
});

export async function requireSuperadmin() {
  const context = await requireAdmin();
  if (!context.isSuperadmin) {
    redirect("/users?error=" + encodeURIComponent("Only the superadmin can change who is an admin."));
  }
  return context;
}

// PostgREST caps responses at 1000 rows, so page through everything.
export async function fetchAll<T>(
  supabase: SupabaseClient,
  table: string,
  columns: string,
): Promise<T[]> {
  const pageSize = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .order("id")
      .range(from, from + pageSize - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < pageSize) return rows;
  }
}

export function displayName(
  profile: { first_name: string | null; last_name: string | null } | undefined,
  fallback = "Unknown",
) {
  const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
  return name || fallback;
}

export function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  });
}
