import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { getResource, text, type Row } from "@/lib/resources";
import { Flash } from "../../media/shared";

const PAGE_SIZE = 25;

export default async function ResourceListPage({
  params,
  searchParams,
}: {
  params: Promise<{ resource: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { supabase } = await requireAdmin();
  const { resource: slug } = await params;
  const resource = getResource(slug);
  if (!resource) notFound();

  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number(sp.page) || 1);

  let query = supabase.from(resource.table).select(resource.select, { count: "exact" });

  if (q && resource.search?.length) {
    const safe = q.replace(/[%,()*\\]/g, " ");
    query = query.or(resource.search.map((column) => `${column}.ilike.%${safe}%`).join(","));
  }
  const activeFilters: Record<string, string> = {};
  for (const filter of resource.filters ?? []) {
    const value = sp[filter.param];
    if (value && filter.options.some((o) => o.value === value)) {
      query = query.eq(filter.column, value);
      activeFilters[filter.param] = value;
    }
  }

  const { data, count, error } = await query
    .order(resource.order.column, { ascending: resource.order.ascending })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const rows = (data ?? []) as unknown as Row[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const link = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    for (const [key, value] of Object.entries(activeFilters)) params.set(key, value);
    if (p > 1) params.set("page", String(p));
    return `/data/${resource.slug}${params.size ? `?${params}` : ""}`;
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <Link href="/data">Data</Link> / {resource.group}
          </p>
          <h1>{resource.title}</h1>
          <p className="muted small">{resource.blurb}</p>
        </div>
        {resource.can.create && (
          <Link href={`/data/${resource.slug}/new`} className="button primary">
            + New {resource.singular}
          </Link>
        )}
      </div>

      {resource.note && (
        <p className="notice" role="note">
          {resource.notLive && <span className="pill warn">Not live yet</span>} {resource.note}
        </p>
      )}
      <Flash deleted={sp.deleted} error={sp.error ?? error?.message} />

      {(resource.search || resource.filters) && (
        <form className="toolbar" action={`/data/${resource.slug}`}>
          {resource.search && (
            <input name="q" placeholder="Search…" defaultValue={q} style={{ flex: 1, minWidth: 200 }} />
          )}
          {(resource.filters ?? []).map((filter) => (
            <select key={filter.param} name={filter.param} defaultValue={activeFilters[filter.param] ?? ""}>
              <option value="">All {filter.label.toLowerCase()}s</option>
              {filter.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ))}
          <button className="button" type="submit">
            Filter
          </button>
        </form>
      )}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {resource.columns.map((c) => (
                <th key={c.key} className={c.className?.includes("num") ? "num" : undefined}>
                  {c.label}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={resource.columns.length + 1} className="muted">
                  Nothing here yet.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={String(row.id)}>
                {resource.columns.map((c) => (
                  <td key={c.key} className={c.className}>
                    {c.get ? c.get(row) : text(row[c.key])}
                  </td>
                ))}
                <td>
                  <Link href={`/data/${resource.slug}/${row.id}`}>{resource.can.update ? "Edit" : "View"}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <span className="muted small">
          {total.toLocaleString()} {total === 1 ? resource.singular : `${resource.singular}s`} · page {page} of {pages}
        </span>
        {page > 1 && (
          <Link className="button" href={link(page - 1)}>
            ← Prev
          </Link>
        )}
        {page < pages && (
          <Link className="button" href={link(page + 1)}>
            Next →
          </Link>
        )}
      </div>
    </>
  );
}
