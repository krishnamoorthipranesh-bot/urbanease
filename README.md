# UrbanEase – Civic Reporting System

A multi-page responsive starter recreation based on the publicly visible UrbanEase pages:
home, report issue, complaint tracking and volunteer registration. It also includes a basic staff dashboard.

## Stack
- HTML, CSS, vanilla JavaScript, Bootstrap 5
- Supabase Auth, Postgres and Storage
- Deployable as a static site on Vercel

## Setup
1. Create a Supabase project.
2. Open SQL Editor and run `schema.sql`.
3. In Supabase Project Settings → API, copy the Project URL and anon/public key.
4. Put those values in `app.js` as `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
5. Create a staff account in Supabase Authentication.
6. Copy that user's UUID and run the final `insert into public.staff_users...` statement in `schema.sql`.
7. Deploy this folder to Vercel (Framework Preset: Other; output directory: project root).

## Important security notes
- Never put a Supabase `service_role` key in frontend code.
- The starter allows public complaint lookup by reference. This means anyone who knows a reference can view its complaint details. For a production deployment, add a private access token or OTP verification and return only minimal status fields from a server-side endpoint.
- Staff dashboard access is controlled by the `staff_users` table and RLS.
- Public image bucket means uploaded images can be viewed by URL. Do not upload sensitive images.
- Add rate limiting, CAPTCHA, abuse reporting, retention policy and server-side validation before production use.
- Volunteer registrations are insert-only for the public; staff can view them in the database. A dedicated volunteer admin screen can be added.

## Pages
- `index.html`
- `report.html`
- `track.html`
- `volunteer.html`
- `admin.html`

This is a clean-room recreation of visible page structure and common workflows, not the original website's source code or exact backend implementation.