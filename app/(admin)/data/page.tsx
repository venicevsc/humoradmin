import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { GROUPS, RESOURCES, capabilities } from "@/lib/resources";

const ELSEWHERE = [
  {
    href: "/users",
    title: "Users",
    blurb: "Everyone with a profile, their activity, and who can open this panel.",
    chips: ["Read", "Make admin or superadmin"],
  },
  {
    href: "/media",
    title: "AI generated media: captions",
    blurb: "Every AI caption, with its votes and the prompts that produced it.",
    chips: ["Read", "Create", "Update", "Delete"],
  },
  {
    href: "/media/photos",
    title: "Images",
    blurb: "The photos captions hang off, including uploading new ones.",
    chips: ["Read", "Create (upload)", "Update (replace)", "Delete"],
  },
];

export default async function DataHubPage() {
  const { supabase } = await requireAdmin();

  const counts = new Map(
    await Promise.all(
      RESOURCES.map(async (r) => {
        const { count } = await supabase.from(r.table).select("*", { count: "exact", head: true });
        return [r.slug, count ?? 0] as const;
      }),
    ),
  );

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Admin</p>
          <h1>Data</h1>
        </div>
        <span className="muted small">Everything this panel can read or change</span>
      </div>

      {GROUPS.map((group) => (
        <section key={group} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2>{group}</h2>
          <div className="grid two">
            {RESOURCES.filter((r) => r.group === group).map((r) => (
              <Link key={r.slug} href={`/data/${r.slug}`} className="card hub-card">
                <div className="card-head">
                  <strong>{r.title}</strong>
                  <span className="pill">{counts.get(r.slug)?.toLocaleString()}</span>
                </div>
                <p className="small muted">{r.blurb}</p>
                {r.notLive && (
                  <p>
                    <span className="pill warn">Not live yet</span>
                  </p>
                )}
                <div className="chips">
                  {capabilities(r).map((c) => (
                    <span key={c} className="pill">
                      {c}
                    </span>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2>Elsewhere in the admin</h2>
        <div className="grid two">
          {ELSEWHERE.map((e) => (
            <Link key={e.href} href={e.href} className="card hub-card">
              <strong>{e.title}</strong>
              <p className="small muted">{e.blurb}</p>
              <div className="chips">
                {e.chips.map((c) => (
                  <span key={c} className="pill">
                    {c}
                  </span>
                ))}
              </div>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
