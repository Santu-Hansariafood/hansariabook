insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'employee-profile-photos',
  'employee-profile-photos',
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

drop policy if exists employee_profile_photos_client_access_denied on storage.objects;
create policy employee_profile_photos_client_access_denied
  on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'employee-profile-photos')
  with check (bucket_id <> 'employee-profile-photos');
