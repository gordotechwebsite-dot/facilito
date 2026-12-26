import Link from 'next/link';
import { Suspense } from 'react';

import { DRIVER_STATUS_LABELS, DRIVER_STATUSES, type DriverStatus } from '@facilito/shared';

import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { signOut } from '../login/actions';
import { StatusBadge } from './status-badge';

async function DriversTable({
  searchParams,
}: {
  searchParams: PageProps<'/conductores'>['searchParams'];
}) {
  const { estado } = await searchParams;
  const status: DriverStatus = DRIVER_STATUSES.includes(estado as DriverStatus)
    ? (estado as DriverStatus)
    : 'pending_verification';
  const { supabase } = await requireAdmin();
  const { data: drivers, error } = await supabase
    .from('driver_profiles')
    .select(
      'user_id, id_number, motorcycle_plate, status, updated_at, city:cities(name), profile:profiles!driver_profiles_user_id_fkey(full_name, phone)',
    )
    .eq('status', status)
    .order('updated_at', { ascending: true });

  return (
    <>
      <nav className="mt-6 flex flex-wrap gap-2">
        {DRIVER_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/conductores?estado=${s}`}
            className={cn(
              'rounded-lg border px-3 py-1.5 text-sm transition-colors',
              s === status
                ? 'border-foreground bg-foreground text-background'
                : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {DRIVER_STATUS_LABELS[s]}
          </Link>
        ))}
      </nav>
      <Card className="mt-4">
        <CardContent>
          {error ? (
            <p className="text-sm text-destructive">No se pudieron cargar: {error.message}</p>
          ) : !drivers.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No hay conductores en este estado.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Aspirante</TableHead>
                  <TableHead>Cédula</TableHead>
                  <TableHead>Ciudad</TableHead>
                  <TableHead>Placa</TableHead>
                  <TableHead>Actualizada</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {drivers.map((d) => (
                  <TableRow key={d.user_id}>
                    <TableCell className="font-medium">
                      {d.profile?.full_name ?? 'Sin nombre'}
                      <div className="text-xs text-muted-foreground">{d.profile?.phone}</div>
                    </TableCell>
                    <TableCell>{d.id_number ?? '—'}</TableCell>
                    <TableCell>{d.city?.name ?? '—'}</TableCell>
                    <TableCell className="font-mono">{d.motorcycle_plate ?? '—'}</TableCell>
                    <TableCell>{formatDateTime(d.updated_at)}</TableCell>
                    <TableCell>
                      <StatusBadge status={d.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/conductores/${d.user_id}`}
                        className="text-sm font-medium underline-offset-4 hover:underline"
                      >
                        Revisar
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

export default function DriversPage(props: PageProps<'/conductores'>) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-6 md:p-10">
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Verificación de conductores</h1>
        <div className="flex items-center gap-2">
          <Link href="/viajes" className="text-sm underline">
            Viajes y chats
          </Link>
          <form action={signOut}>
            <Button type="submit" variant="ghost" size="sm">
              Cerrar sesión
            </Button>
          </form>
        </div>
      </div>
      <p className="mt-1 text-muted-foreground">
        Revisa los datos, documentos y antecedentes de cada aspirante.
      </p>
      <Suspense fallback={<p className="mt-8 text-sm text-muted-foreground">Cargando…</p>}>
        <DriversTable searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
