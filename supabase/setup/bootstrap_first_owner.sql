-- NAYA: one-time first-owner bootstrap.
-- Run ONLY after the intended owner has registered through NAYA and confirmed
-- their email. Replace the email below. Execute as the project database owner
-- in Supabase SQL Editor. This script deliberately refuses to run if an admin
-- team member already exists or if the email is not a single confirmed user.
DO $bootstrap$
DECLARE
  owner_email text := lower(trim('REPLACE_WITH_YOUR_CONFIRMED_EMAIL@example.com'));
  owner_id uuid;
  owner_name text;
BEGIN
  IF owner_email = '' OR owner_email LIKE 'REPLACE_WITH_%' THEN
    RAISE EXCEPTION 'Set owner_email in this script before running it';
  END IF;

  IF EXISTS (SELECT 1 FROM public.admin_team) THEN
    RAISE EXCEPTION 'admin_team is not empty; refusing first-owner bootstrap';
  END IF;

  SELECT u.id,
         COALESCE(NULLIF(u.raw_user_meta_data->>'display_name',''), split_part(u.email,'@',1))
    INTO owner_id, owner_name
    FROM auth.users AS u
   WHERE lower(u.email) = owner_email
     AND u.email_confirmed_at IS NOT NULL;

  IF owner_id IS NULL THEN
    RAISE EXCEPTION 'No confirmed Auth user found for %', owner_email;
  END IF;

  INSERT INTO public.admin_team
    (user_id, email, name_ar, name_en, role_key, perms, active, note)
  VALUES
    (owner_id, owner_email, owner_name, owner_name, 'owner', ARRAY[]::text[], true,
     'Initial NAYA owner bootstrap');
END
$bootstrap$;
