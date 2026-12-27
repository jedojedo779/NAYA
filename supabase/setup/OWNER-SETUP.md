# NAYA first owner setup

The app's existing Supabase email/password dialog supports both account creation and sign-in. The landing-page sign-in action opens it; switch to **Create account** to register.

## Safe first-owner sequence

1. Deploy the NAYA frontend to a real HTTPS URL and add that exact URL to Supabase Auth's Site URL and allowed Redirect URLs.
2. Register the intended owner's normal email through the NAYA app and complete email confirmation.
3. In Supabase Dashboard → SQL Editor for project `wfnenyaqyvoxlzmtzufm`, open `bootstrap_first_owner.sql`, replace the placeholder with that exact confirmed email, and run it once. It refuses to run if `admin_team` is already populated or the email is not confirmed.
4. Read the new user's UUID from `auth.users` by that email and set it as `VITE_APP_OWNER_ID` in the frontend deployment environment, then rebuild/redeploy. Never put a service-role key in frontend environment variables.
5. Sign out and sign in again to verify owner-only admin access.

Do not run the bootstrap before deployment/account registration. Do not share passwords or service-role keys. If an owner already exists, use the existing owner-management workflow instead of this script.
