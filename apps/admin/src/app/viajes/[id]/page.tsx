import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { formatCOP, PAYMENT_METHOD_LABELS, RIDE_STATUS_LABELS } from '@facilito/shared';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { CHAT_ISSUE_LABELS, RIDE_PEOPLE } from '../chat-labels';

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium">{value || '—'}</dd>
    </div>
  );
}

async function RideDetail({ params }: { params: PageProps<'/viajes/[id]'>['params'] }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const [{ data: ride }, { data: messages }] = await Promise.all([
    supabase.from('rides').select(`*, ${RIDE_PEOPLE}`).eq('id', id).maybeSingle(),
    supabase
      .from('ride_messages')
      .select('id, sender_id, body, image_path, is_system, created_at')
      .eq('ride_id', id)
      .order('created_at', { ascending: true }),
  ]);
  if (!ride) notFound();

  const paths = (messages ?? []).flatMap((m) => (m.image_path ? [m.image_path] : []));
  const { data: signed } = paths.length
    ? await supabase.storage.from('ride-chat').createSignedUrls(paths, 60 * 60)
    : { data: [] };
  const photoUrl = new Map(
    (signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])),
  );

  const passengerName = ride.passenger?.full_name ?? 'Pasajero';
  const driverName = ride.driver?.profile?.full_name ?? 'Conductor';
  const nameOf = (sender: string | null) =>
    sender === ride.passenger_id
      ? `${passengerName} (pasajero)`
      : sender === ride.driver_id
        ? `${driverName} (conductor)`
        : 'Usuario';

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Viaje</h1>
        <Badge variant="secondary">{RIDE_STATUS_LABELS[ride.status]}</Badge>
        {ride.chat_reported_at ? (
          <Badge variant="destructive">Chat reportado al equipo</Badge>
        ) : null}
        {ride.chat_reopen_reason ? (
          <Badge variant="destructive">
            Chat reanudado: {CHAT_ISSUE_LABELS[ride.chat_reopen_reason]}
          </Badge>
        ) : null}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_420px]">
        <Card>
          <CardHeader>
            <CardTitle>Datos del viaje</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4">
              <Field label="Pasajero" value={passengerName} />
              <Field label="Teléfono del pasajero" value={ride.passenger?.phone} />
              <Field label="Conductor" value={ride.driver ? driverName : null} />
              <Field label="Teléfono del conductor" value={ride.driver?.profile?.phone} />
              <Field label="Placa" value={ride.driver?.motorcycle_plate} />
              <Field label="Pago" value={PAYMENT_METHOD_LABELS[ride.payment_method]} />
              <Field label="Origen" value={ride.origin_address} />
              <Field label="Destino" value={ride.dest_address} />
              <Field label="Tarifa estimada" value={formatCOP(ride.estimated_fare)} />
              <Field
                label="Tarifa final"
                value={ride.final_fare != null ? formatCOP(ride.final_fare) : null}
              />
              <Field label="Solicitado" value={formatDateTime(ride.created_at)} />
              <Field label="Aceptado" value={formatDateTime(ride.accepted_at)} />
              <Field label="Completado" value={formatDateTime(ride.completed_at)} />
              <Field label="Cancelado" value={formatDateTime(ride.cancelled_at)} />
              <Field label="Motivo de cancelación" value={ride.cancellation_reason} />
              <Field label="Chat reanudado" value={formatDateTime(ride.chat_reopened_at)} />
              <Field label="Chat reportado" value={formatDateTime(ride.chat_reported_at)} />
              <Field
                label="Reportado por"
                value={ride.chat_reported_by ? nameOf(ride.chat_reported_by) : null}
              />
              <Field
                label="Reanudado por"
                value={ride.chat_reopened_by ? nameOf(ride.chat_reopened_by) : null}
              />
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Chat ({messages?.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent className="grid max-h-[70vh] gap-3 overflow-y-auto">
            {!messages?.length ? (
              <p className="text-sm text-muted-foreground">No hay mensajes.</p>
            ) : (
              messages.map((m) =>
                m.is_system ? (
                  <p key={m.id} className="text-center text-xs text-muted-foreground">
                    {m.body} · {nameOf(m.sender_id)} · {formatDateTime(m.created_at)}
                  </p>
                ) : (
                  <div
                    key={m.id}
                    className={cn(
                      'max-w-[85%] rounded-lg border px-3 py-2',
                      m.sender_id === ride.driver_id ? 'self-end justify-self-end bg-muted' : '',
                    )}
                  >
                    <p className="text-xs text-muted-foreground">
                      {nameOf(m.sender_id)} · {formatDateTime(m.created_at)}
                    </p>
                    {m.image_path && photoUrl.get(m.image_path) ? (
                      <a href={photoUrl.get(m.image_path)} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element -- URL firmada temporal */}
                        <img
                          src={photoUrl.get(m.image_path)}
                          alt="Foto del chat"
                          className="mt-1 max-h-64 rounded-md"
                        />
                      </a>
                    ) : null}
                    {m.body ? <p className="mt-0.5 whitespace-pre-wrap text-sm">{m.body}</p> : null}
                  </div>
                ),
              )
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export default function RidePage(props: PageProps<'/viajes/[id]'>) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 p-6 md:p-10">
      <Link href="/viajes" className="text-sm text-muted-foreground hover:text-foreground">
        ← Viajes
      </Link>
      <div className="mt-4">
        <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando…</p>}>
          <RideDetail params={props.params} />
        </Suspense>
      </div>
    </main>
  );
}
