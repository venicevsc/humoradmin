"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { getResource, type Resource } from "@/lib/resources";

type Value = string | number | boolean | null;

function fail(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}

function friendly(error: { code?: string; message: string }) {
  switch (error.code) {
    case "23503":
      return "This is still in use by other records, so it can't be changed or deleted.";
    case "23505":
      return "That value already exists.";
    case "23514":
      return "That value isn't allowed.";
    case "42501":
      return "You don't have permission to do that.";
    default:
      return error.message;
  }
}

// Only fields declared in the resource's config are ever read from the form,
// and each is validated against its declared type and limits.
function parseFields(resource: Resource, form: FormData, back: string) {
  const values: Record<string, Value> = {};

  for (const field of resource.fields) {
    if (field.readOnly) continue;
    const raw = form.get(field.name);
    const label = field.label;

    if (field.type === "boolean") {
      values[field.name] = raw === "on";
      continue;
    }

    if (field.type === "number") {
      const s = String(raw ?? "").trim();
      if (s === "") {
        if (field.required) fail(back, `${label} is required.`);
        values[field.name] = field.default !== undefined ? Number(field.default) : null;
        continue;
      }
      const n = Number(s);
      if (!Number.isInteger(n)) fail(back, `${label} must be a whole number.`);
      const min = field.min ?? -32768;
      const max = field.maxValue ?? 32767;
      if (n < min || n > max) fail(back, `${label} must be between ${min} and ${max}.`);
      values[field.name] = n;
      continue;
    }

    if (field.type === "select") {
      const s = String(raw ?? "").trim();
      if (!s) {
        if (field.required) fail(back, `Pick a ${label.toLowerCase()}.`);
        values[field.name] = null;
        continue;
      }
      const n = Number(s);
      if (!Number.isInteger(n) || n <= 0) fail(back, `Pick a valid ${label.toLowerCase()}.`);
      values[field.name] = n;
      continue;
    }

    let s = String(raw ?? "").trim();
    if (field.lowercase) s = s.toLowerCase();
    if (!s) {
      if (field.required) fail(back, `${label} is required.`);
      values[field.name] = field.nullable ? null : "";
      continue;
    }
    if (field.max && s.length > field.max) fail(back, `${label} must be ${field.max} characters or fewer.`);
    if (field.min && s.length < field.min) fail(back, `${label} must be at least ${field.min} characters.`);
    if (field.pattern && !field.pattern.test(s)) fail(back, field.patternMessage ?? `${label} isn't valid.`);
    values[field.name] = s;
  }

  return values;
}

export async function saveRow(form: FormData) {
  const { supabase } = await requireAdmin();
  const resource = getResource(String(form.get("resource") ?? ""));
  if (!resource) redirect("/data");

  const rawId = String(form.get("id") ?? "");
  const isUpdate = rawId !== "";
  const id = Number(rawId);
  const list = `/data/${resource.slug}`;

  if (isUpdate && !Number.isInteger(id)) redirect(list);
  if (isUpdate ? !resource.can.update : !resource.can.create) {
    fail(list, "That isn't allowed for this data.");
  }

  const back = isUpdate ? `${list}/${id}` : `${list}/new`;
  const values = parseFields(resource, form, back);

  if (isUpdate) {
    const { data, error } = await supabase.from(resource.table).update(values).eq("id", id).select("id");
    if (error) fail(back, friendly(error));
    if (!data?.length) fail(back, "Nothing was updated. The record may have been removed.");
    revalidatePath(list);
    redirect(`${back}?saved=1`);
  }

  const { data, error } = await supabase.from(resource.table).insert(values).select("id").single();
  if (error) fail(back, friendly(error));
  revalidatePath(list);
  redirect(`${list}/${data.id}?saved=1`);
}

export async function removeRow(form: FormData) {
  const { supabase } = await requireAdmin();
  const resource = getResource(String(form.get("resource") ?? ""));
  if (!resource) redirect("/data");

  const list = `/data/${resource.slug}`;
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) redirect(list);
  if (!resource.can.delete) fail(list, "That isn't allowed for this data.");

  const { data, error } = await supabase.from(resource.table).delete().eq("id", id).select("id");
  if (error) fail(`${list}/${id}`, friendly(error));
  if (!data?.length) fail(`${list}/${id}`, "Nothing was deleted. The record may already be gone.");

  revalidatePath(list);
  redirect(`${list}?deleted=1`);
}
