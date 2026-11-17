-- Profile pictures (17 Nov 2026).
--
-- A person can pick one of the app's drawn avatars (stored as "preset:<key>" in profiles.avatar_url, nothing
-- to upload) or upload a photo from their phone. Photos go to the storage bucket `avatars`:
--   · each person writes only inside their own folder  <user id>/<name>.jpg
--   · a real account is needed to upload (a guest can still pick an avatar)
--   · files are small JPEG / PNG / WebP pictures, at most 1 MB
--   · pictures can be read by address (the app shows them from their public address); the list of files cannot
-- Additive: no table or row is changed. Deleting an account removes the folder (see delete-account).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars bucket: owner adds" on storage.objects;
drop policy if exists "avatars bucket: owner reads" on storage.objects;
drop policy if exists "avatars bucket: owner deletes" on storage.objects;
create policy "avatars bucket: owner adds" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );
-- needed to delete one's own file (the storage service looks the row up first); it does not let anyone list other people's files
create policy "avatars bucket: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars bucket: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
