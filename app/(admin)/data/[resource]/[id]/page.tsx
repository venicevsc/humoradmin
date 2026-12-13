import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate, requireAdmin } from "@/lib/admin";
import { getResource, text, type Row } from "@/lib/resources";
import { Flash } from "../../../media/shared";
import { DeleteResource, ResourceForm } from "../../form";
import { loadOptions } from "../../options";

export default async function ResourceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ resource: string; id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { supabase } = await requireAdmin();
  const { resource: slug, id: rawId } = await params;
  const { error, saved } = await searchParams;

  const resource = getResource(slug);
  const id = Number(rawId);
  if (!resource || !Number.isInteger(id)) notFound();

  const { data } = await supabase.from(resource.table).select(resource.select).eq("id", id).maybeSingle();
  const row = data as unknown as Row | null;
  if (!row) notFound();

  const [options, related] = await Promise.all([
    loadOptions(supabase, resource),
    Promise.all(
      (resource.related ?? []).map(async (rel) => {
        const { data: relatedRows } = await supabase
          .from(rel.table)
          .select(rel.select)
          .eq(rel.fk, id)
          .order(rel.order);
        return { rel, rows: (relatedRows ?? []) as unknown as Row[] };
      }),
    ),
  ]);

  const created = (row.created_datetime_utc as string | undefined) ?? (row.created_at as string | undefined);
  const modified = row.modified_datetime_utc as string | undefined;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <Link href={`/data/${resource.slug}`}>{resource.title}</Link> / #{id}
          </p>
          <h1>{resource.can.update ? `Edit ${resource.singular}` : `${resource.singular[0].toUpperCase()}${resource.singular.slice(1)} #${id}`}</h1>
        </div>
        <span className="muted small">
          {created && <>Created {formatDate(created)}</>}
          {modified && modified !== created && <> · Updated {formatDate(modified)}</>}
        </span>
      </div>

      {resource.note && (
        <p className="notice" role="note">
          {resource.notLive && <span className="pill warn">Not live yet</span>} {resource.note}
        </p>
      )}
      <Flash error={error} saved={saved} />

      <div className="grid two">
        {resource.can.update ? (
          <ResourceForm resource={resource} row={row} options={options} submitLabel="Save changes" />
        ) : (
          <section className="card">
            <dl className="defs">
              {resource.columns.map((c) => (
                <div key={c.key}>
                  <dt>{c.label}</dt>
                  <dd>{c.get ? c.get(row) : text(row[c.key])}</dd>
                </div>
              ))}
            </dl>
            {resource.fields.map((f) => (
              <div key={f.name}>
                <h2>{f.label}</h2>
                {f.type === "textarea" ? (
                  <pre className="prewrap">{text(row[f.name])}</pre>
                ) : (
                  <p>{text(row[f.name])}</p>
                )}
              </div>
            ))}
          </section>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {related.map(({ rel, rows }) => (
            <section key={rel.title} className="card">
              <h2>
                {rel.title} ({rows.length})
              </h2>
              {rows.length === 0 ? (
                <p className="small muted">None yet.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        {rel.columns.map((c) => (
                          <th key={c.key} className={c.className?.includes("num") ? "num" : undefined}>
                            {c.label}
                          </th>
                        ))}
                        {rel.href && <th />}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={String(r.id)}>
                          {rel.columns.map((c) => (
                            <td key={c.key} className={c.className}>
                              {c.get ? c.get(r) : text(r[c.key])}
                            </td>
                          ))}
                          {rel.href && (
                            <td>
                              <Link href={rel.href(r)}>Open</Link>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}

          {resource.can.delete && <DeleteResource resource={resource} id={id} />}
        </div>
      </div>
    </>
  );
}
