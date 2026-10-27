import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { getResource } from "@/lib/resources";
import { Flash } from "../../../media/shared";
import { ResourceForm } from "../../form";
import { loadOptions } from "../../options";

export default async function NewResourcePage({
  params,
  searchParams,
}: {
  params: Promise<{ resource: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const { resource: slug } = await params;
  const { error } = await searchParams;

  const resource = getResource(slug);
  if (!resource || !resource.can.create) notFound();

  const options = await loadOptions(supabase, resource);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <Link href={`/data/${resource.slug}`}>{resource.title}</Link> / New
          </p>
          <h1>New {resource.singular}</h1>
        </div>
      </div>

      {resource.note && (
        <p className="notice" role="note">
          {resource.note}
        </p>
      )}
      <Flash error={error} />

      <div style={{ maxWidth: 640 }}>
        <ResourceForm resource={resource} options={options} submitLabel={`Create ${resource.singular}`} />
      </div>
    </>
  );
}
