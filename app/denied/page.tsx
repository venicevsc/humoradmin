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
        <h1>Not an admin</h1>
        <p className="muted">
          You&apos;re signed in as <strong>{user?.email}</strong>, but this
          account doesn&apos;t have admin access. Ask the superadmin to make
          you an admin from the Users page.
        </p>
        <SignOutButton className="button wide" />
      </div>
    </main>
  );
}
