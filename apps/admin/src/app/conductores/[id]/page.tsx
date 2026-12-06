import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import {
  DRIVER_DOCUMENTS,
  DRIVER_VERIFICATION_CHECKLIST,
  STORAGE_BUCKETS,
  type DriverChecklistKey,
} from '@facilito/shared';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { requireAdmin } from '@/lib/auth';
import { formatDate, formatDateTime } from '@/lib/format';

import { StatusBadge } from '../status-badge';
import { ReviewForm } from './review-form';

const SIGNED_URL_SECONDS = 60 * 10;

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium">{value || '—'}</dd>
    </div>
  );
}

async function DriverDetail({ params }: { params: PageProps<'/conductores/[id]'>['params'] }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: driver } = await supabase
    .from('driver_profiles')
    .select('*, city:cities(name), profile:profiles!driver_profiles_user_id_fkey(full_name, phone)')
    .eq('user_id', id)
    .maybeSingle();
  if (!driver) notFound();

  const paths = DRIVER_DOCUMENTS.map(({ key }) => driver[key]).filter((p): p is string =>
    Boolean(p),
  );
  const { data: signed } = paths.length
    ? await supabase.storage
        .from(STORAGE_BUCKETS.driverDocuments)
        .createSignedUrls(paths, SIGNED_URL_SECONDS)
    : { data: [] };
  const urlByPath = new Map(
    (signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl]] : [])),
  );
  const checklist = (driver.verification_checklist ?? {}) as Partial<
    Record<DriverChecklistKey, boolean>
  >;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">
          {driver.profile?.full_name ?? 'Sin nombre'}
        </h1>
        <StatusBadge status={driver.status} />
      </div>
      {driver.rejection_reason && driver.status !== 'active' ? (
        <p className="mt-2 text-sm text-muted-foreground">Motivo: {driver.rejection_reason}</p>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Datos del aspirante</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
                <Field label="Cédula" value={driver.id_number} />
                <Field label="Fecha de expedición" value={formatDate(driver.id_issue_date)} />
                <Field label="Ciudad" value={driver.city?.name} />
                <Field label="Teléfono de contacto" value={driver.contact_phone} />
                <Field label="Teléfono de la cuenta" value={driver.profile?.phone} />
                <Field label="Correo" value={driver.email} />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Moto y licencia</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
                <Field label="Placa" value={driver.motorcycle_plate} />
                <Field label="Marca" value={driver.motorcycle_brand} />
                <Field label="Modelo" value={driver.motorcycle_model} />
                <Field label="Año" value={driver.motorcycle_year} />
                <Field label="Color" value={driver.motorcycle_color} />
                <Field label="Licencia" value={driver.license_number} />
                <Field label="Categoría" value={driver.license_category} />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Referencias y autorización</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4">
                <Field
                  label="Referencia 1"
                  value={
                    driver.reference1_name &&
                    `${driver.reference1_name} · ${driver.reference1_phone}`
                  }
                />
                <Field
                  label="Referencia 2"
                  value={
                    driver.reference2_name &&
                    `${driver.reference2_name} · ${driver.reference2_phone}`
                  }
                />
                <Field
                  label="Tratamiento de datos y antecedentes"
                  value={
                    driver.data_consent_accepted
                      ? `Aceptado el ${formatDateTime(driver.data_consent_accepted_at)}`
                      : 'No aceptado'
                  }
                />
                <Field label="Última revisión" value={formatDateTime(driver.reviewed_at)} />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Documentos</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {DRIVER_DOCUMENTS.map(({ key, label }) => {
                  const path = driver[key];
                  const url = path ? urlByPath.get(path) : undefined;
                  return (
                    <figure key={key} className="grid gap-1.5">
                      {url ? (
                        <a href={url} target="_blank" rel="noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element -- URL firmada y temporal */}
                          <img
                            src={url}
                            alt={label}
                            className="aspect-[4/3] w-full rounded-lg border object-cover"
                          />
                        </a>
                      ) : (
                        <div className="flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
                          Sin foto
                        </div>
                      )}
                      <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
                    </figure>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit lg:sticky lg:top-6">
          <CardHeader>
            <CardTitle>Verificación interna</CardTitle>
          </CardHeader>
          <CardContent>
            <ReviewForm
              driverId={driver.user_id}
              status={driver.status}
              items={DRIVER_VERIFICATION_CHECKLIST.map(({ key, label }) => ({
                key,
                label,
                checked: checklist[key] === true,
              }))}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export default function DriverPage(props: PageProps<'/conductores/[id]'>) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 p-6 md:p-10">
      <Link href="/conductores" className="text-sm text-muted-foreground hover:text-foreground">
        ← Solicitudes
      </Link>
      <div className="mt-4">
        <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando…</p>}>
          <DriverDetail params={props.params} />
        </Suspense>
      </div>
    </main>
  );
}
