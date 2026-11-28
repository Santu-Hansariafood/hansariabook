insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'company-logos',
  'company-logos',
  true,
  2097152,
  array['image/jpeg', 'image/png']
)
on conflict (id) do update
set
  name = excluded.name,
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists company_logos_client_access_denied on storage.objects;
create policy company_logos_client_access_denied
  on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'company-logos')
  with check (bucket_id <> 'company-logos');
