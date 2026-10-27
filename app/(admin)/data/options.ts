import type { SupabaseClient } from "@supabase/supabase-js";
import type { Resource, Row } from "@/lib/resources";
import type { OptionMap } from "./form";

// Loads the choices for every <select> field of a resource.
export async function loadOptions(supabase: SupabaseClient, resource: Resource): Promise<OptionMap> {
  const map: OptionMap = {};

  await Promise.all(
    resource.fields
      .filter((f) => f.options)
      .map(async (f) => {
        const { table, label } = f.options!;
        const { data } = await supabase.from(table).select(`id, ${label}`).order(label).limit(500);
        map[f.name] = ((data ?? []) as unknown as Row[]).map((r) => ({
          id: Number(r.id),
          label: String(r[label] ?? r.id),
        }));
      }),
  );

  return map;
}
