# Humor Admin

**[Live app](https://humoradmin.vercel.app)** (admins only) · Next.js 16 · TypeScript · Supabase · Vercel

A role-based admin panel for [Venice-Style Jokes](https://github.com/venicevsc/venice-style-jokes):
manage users, AI-generated media, prompts and models, with access enforced all the way down to the
database. See [Security](#security).

This is part of **The Humor Project**, my semester-long project for a Design for Generative AI class,
alongside [Tamagotchi Humor Study](https://github.com/venicevsc/tamagotchi-humor-study) and
[Humor Chains](https://github.com/venicevsc/humorchains).

## What you can do here

| Area | Read | Create | Update | Delete |
| --- | :-: | :-: | :-: | :-: |
| **Users** (`/users`): profiles, emails, activity | yes | | give/remove admin and superadmin | |
| **AI generated media**: captions (`/media`) | yes | yes | yes | yes |
| **Images** (`/media/photos`): includes uploading and replacing files | yes | yes | yes | yes |
| **Prompt chains** (`/data/prompt-chains`) | yes | | | |
| **Prompt chain steps** (`/data/prompt-chain-steps`) | yes | | | |
| **Prompt chain mix** (`/data/prompt-chain-mix`) | yes | | yes | |
| **Terms** (`/data/terms`) | yes | yes | yes | yes |
| **Generation requests** (`/data/generation-requests`) | yes | | | |
| **AI generation examples** (`/data/caption-examples`) | yes | yes | yes | yes |
| **LLM models** (`/data/llm-models`) | yes | yes | yes | yes |
| **LLM providers** (`/data/llm-providers`) | yes | yes | yes | yes |
| **LLM responses** (`/data/llm-responses`) | yes | | | |
| **Allowed signup domains** (`/data/signup-domains`) | yes | yes | yes | yes |
| **Whitelisted email addresses** (`/data/whitelisted-emails`) | yes | yes | yes | yes |

Also: **Stats** (`/`) and **Votes** (`/votes`, read-only). `/data` lists everything above with counts.

The `/data/*` screens are generated from one config, `lib/resources.tsx`: each resource declares its
table, columns, form fields, validation and which of create/update/delete are allowed. The same rules are
enforced in the database, so a read-only resource has no write policy at all.

Table and column names follow the course's teaching schema. Generation requests and LLM responses are
read-only **views** over what the caption app already records (`generations` + `captions`), so they
are always current and never stored twice.

### What the live caption app does with it

- **LLM models**: the caption and chat routes try the *active* Google models in *fallback order*
  (`active_llm_models()`); the built-in list is only used if that lookup fails.
- **Allowed signup domains** and **whitelisted emails**: enforced at sign-in (`my_signup_allowed()`).
  While both are empty anyone can sign in; once either has an entry, only matching emails can, and
  superadmins always can.
- Prompt chains, steps, mix, terms and generation examples are reference data for now: they mirror the
  prompts the app uses, but the app doesn't read them yet.

## Who gets in

Only a **superadmin** (`profiles.is_superadmin = true`). A superadmin can give or remove superadmin and
admin for other people on the Users page, never for themselves. **Admin** is a label: it does not open the
panel.

## Security

Every route is behind Google login **and** `is_superadmin`, checked in three places:

1. `proxy.ts` redirects signed-out users to `/login` and everyone else to `/denied`.
2. `requireAdmin()` in `lib/admin.ts` runs in the admin layout, every page and every server action.
3. Row-level security: admin policies use `public.has_admin_access()`, which is true only for a
   superadmin, so even a request made directly with the public anon key can't read or change anything
   it shouldn't. No service-role key is used anywhere.

A trigger on `profiles` stops anyone but a superadmin from changing roles, and nobody can change their own.

## Won't you be locked out?

Yes, if the flags could only be set from inside the admin area. The way out is that the project owner
already has access that doesn't go through the app: the Supabase dashboard. The SQL Editor runs as the
`postgres` role, which bypasses RLS and the trigger, so the superadmin is granted by hand there (the last
statement in `supabase/admin.sql`). After that, superadmins can add others from the Users page.

## Setup

Run these in the Supabase SQL Editor, in order, after the caption app's own SQL:

1. `supabase/admin.sql`: the superadmin flag, trigger and first admin policies.
2. `supabase/admin_data.sql`: the data tables, views, RLS and storage rules.
3. `supabase/admin_data_seed.sql`: starter data (providers, models, prompt chains, terms, examples).

If the database was set up before the panel became superadmin-only, also run `supabase/superadmin_only.sql`. For the role buttons on the Users page, run
`supabase/role_buttons.sql` after that.

Then:

4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel.
5. Add `https://<admin-domain>/auth/callback` to Supabase → Authentication → URL Configuration → Redirect URLs.

Don't re-run the whole of `admin.sql` after `admin_data.sql`: it recreates older functions and policies.
