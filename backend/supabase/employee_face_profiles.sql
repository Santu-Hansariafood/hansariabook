-- Face templates and image-retention metadata are stored in MongoDB.
-- This file configures private Supabase Storage buckets for image files only.
-- Existing legacy Postgres tables are intentionally left untouched for migration/rollback.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attendance-face-images',
  'attendance-face-images',
  false,
  5242880,
  array['image/jpeg']
)
on conflict (id) do update
set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'employee-face-profiles',
  'employee-face-profiles',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists attendance_face_images_client_access_denied on storage.objects;
create policy attendance_face_images_client_access_denied
  on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'attendance-face-images')
  with check (bucket_id <> 'attendance-face-images');

drop policy if exists employee_face_profiles_client_access_denied on storage.objects;
create policy employee_face_profiles_client_access_denied
  on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'employee-face-profiles')
  with check (bucket_id <> 'employee-face-profiles');

