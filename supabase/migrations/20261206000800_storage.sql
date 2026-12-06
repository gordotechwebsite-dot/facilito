-- Facilito · Buckets de almacenamiento
-- Las rutas siguen el formato `<user_id>/<archivo>` para que cada usuario solo acceda a su carpeta.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('driver-documents', 'driver-documents', false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('payment-receipts', 'payment-receipts', false, 5242880,
   array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "Avatares: cada usuario sube a su carpeta"
on storage.objects for insert
to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Avatares: cada usuario actualiza su carpeta"
on storage.objects for update
to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Avatares: cada usuario borra su carpeta"
on storage.objects for delete
to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Documentos y comprobantes: el dueño sube"
on storage.objects for insert
to authenticated
with check (
  bucket_id in ('driver-documents', 'payment-receipts')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Documentos y comprobantes: el dueño ve los suyos"
on storage.objects for select
to authenticated
using (
  bucket_id in ('driver-documents', 'payment-receipts')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Documentos y comprobantes: el dueño reemplaza"
on storage.objects for update
to authenticated
using (
  bucket_id in ('driver-documents', 'payment-receipts')
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id in ('driver-documents', 'payment-receipts')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Documentos y comprobantes: admin ve todo"
on storage.objects for select
to authenticated
using (bucket_id in ('driver-documents', 'payment-receipts') and (select private.is_admin()));
