import { createClient } from "@/lib/supabase/server";
import SignOutButton from "../sign-out-button";

export default async function DeniedPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="center">
      <div className="card narrow">
        <p className="eyebrow">403</p>
        <h1>Superadmins only</h1>
        <p className="muted">
          You&apos;re signed in as <strong>{user?.email}</strong>, but this
          account isn&apos;t a superadmin, so it can&apos;t open the admin area. The
          project owner can grant that in the database.
        </p>
        <SignOutButton className="button wide" />
      </div>
    </main>
  );
}
