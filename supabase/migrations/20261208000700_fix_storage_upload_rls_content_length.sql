-- Fix the Storage upload RLS size check.
--
-- Supabase evaluates the storage.objects INSERT policy before it writes the
-- object. During that permission check, the incoming request size is exposed
-- as metadata.contentLength (for standard uploads and TUS uploads), not
-- metadata.size. The final stored object metadata is populated only later.
--
-- Keep all existing security boundaries: authenticated role, private bucket,
-- user-owned folder, matching reservation path, and exact reserved byte count.

drop policy if exists "Studio users can upload reserved files" on storage.objects;

create policy "Studio users can upload reserved files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'studio-shared'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and nullif(objects.metadata->>'contentLength', '') is not null
  and exists (
    select 1
    from public.studio_files f
    where f.user_id = (select auth.uid())
      and f.object_path = objects.name
      and f.size_bytes = nullif(objects.metadata->>'contentLength', '')::bigint
  )
);
