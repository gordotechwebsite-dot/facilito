import Link from 'next/link';
import { Suspense } from 'react';

import { RIDE_STATUS_LABELS } from '@facilito/shared';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { CHAT_ISSUE_LABELS, RIDE_PEOPLE } from './chat-labels';

const FILTERS = [
  { key: 'problemas', label: 'Chats con problemas' },
  { key: 'todos', label: 'Todos los viajes' },
] as const;

async function RidesTable({
  searchParams,
}: {
  searchParams: PageProps<'/viajes'>['searchParams'];
}) {
  const { filtro } = await searchParams;
  const onlyIssues = filtro !== 'todos';
  const { supabase } = await requireAdmin();
  let query = supabase
    .from('rides')
    .select(
      `id, status, origin_address, dest_address, created_at, chat_reopened_at, chat_reopen_reason, chat_reported_at, ${RIDE_PEOPLE}`,
    )
    .order('created_at', { ascending: false })
    .limit(100);
  if (onlyIssues) query = query.or('chat_reopened_at.not.is.null,chat_reported_at.not.is.null');
  const { data: rides, error } = await query;

  return (
    <>
      <nav className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={`/viajes?filtro=${f.key}`}
            className={cn(
              'rounded-lg border px-3 py-1.5 text-sm transition-colors',
              (f.key === 'todos') !== onlyIssues
                ? 'border-foreground bg-foreground text-background'
                : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      <Card className="mt-4">
        <CardContent>
          {error ? (
            <p className="text-sm text-destructive">No se pudieron cargar: {error.message}</p>
          ) : !rides.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {onlyIssues ? 'Nadie ha reportado ni reanudado un chat.' : 'No hay viajes.'}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Pasajero</TableHead>
                  <TableHead>Conductor</TableHead>
                  <TableHead>Recorrido</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Problema</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rides.map((ride) => (
                  <TableRow key={ride.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(ride.created_at)}
                    </TableCell>
                    <TableCell>{ride.passenger?.full_name ?? '—'}</TableCell>
                    <TableCell>{ride.driver?.profile?.full_name ?? '—'}</TableCell>
                    <TableCell className="max-w-64 truncate text-muted-foreground">
                      {ride.origin_address} → {ride.dest_address}
                    </TableCell>
                    <TableCell>{RIDE_STATUS_LABELS[ride.status]}</TableCell>
                    <TableCell>
                      {ride.chat_reported_at || ride.chat_reopen_reason ? (
                        <div className="flex flex-wrap gap-1">
                          {ride.chat_reported_at ? (
                            <Badge variant="destructive">Reportado</Badge>
                          ) : null}
                          {ride.chat_reopen_reason ? (
                            <Badge variant="destructive">
                              {CHAT_ISSUE_LABELS[ride.chat_reopen_reason]}
                            </Badge>
                          ) : null}
                        </div>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link href={`/viajes/${ride.id}`} className="text-sm underline">
                        Ver
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}

export default function RidesPage(props: PageProps<'/viajes'>) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 p-6 md:p-10">
      <Link href="/conductores" className="text-sm text-muted-foreground hover:text-foreground">
        ← Conductores
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Viajes y chats</h1>
      <p className="mt-1 text-muted-foreground">
        Revisa cualquier viaje y su conversación. Los chats reanudados por un problema salen
        primero.
      </p>
      <Suspense fallback={<p className="mt-8 text-sm text-muted-foreground">Cargando…</p>}>
        <RidesTable searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
