insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'office-policies',
  'office-policies',
  false,
  5242880,
  array['application/pdf']
)
on conflict (id) do update
set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists office_policies_client_access_denied on storage.objects;
create policy office_policies_client_access_denied
  on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'office-policies')
  with check (bucket_id <> 'office-policies');
