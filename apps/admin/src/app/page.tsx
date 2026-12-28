import Link from 'next/link';
import { Suspense } from 'react';

import { APP_NAME, formatCOP } from '@facilito/shared';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { createClient } from '@/lib/supabase/server';

async function CitiesTable() {
  const supabase = await createClient();
  const { data: cities, error } = await supabase
    .from('cities')
    .select(
      'id, name, base_fare, per_km_rate, per_min_rate, minimum_fare, commission_percentage, is_active',
    )
    .order('name');

  if (error) {
    return (
      <p className="text-sm text-destructive">
        No se pudieron cargar las ciudades: {error.message}
      </p>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Ciudad</TableHead>
          <TableHead className="text-right">Banderazo</TableHead>
          <TableHead className="text-right">Por km</TableHead>
          <TableHead className="text-right">Por minuto</TableHead>
          <TableHead className="text-right">Mínima</TableHead>
          <TableHead className="text-right">Comisión</TableHead>
          <TableHead>Estado</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cities.map((city) => (
          <TableRow key={city.id}>
            <TableCell className="font-medium">{city.name}</TableCell>
            <TableCell className="text-right">{formatCOP(city.base_fare)}</TableCell>
            <TableCell className="text-right">{formatCOP(city.per_km_rate)}</TableCell>
            <TableCell className="text-right">{formatCOP(city.per_min_rate)}</TableCell>
            <TableCell className="text-right">{formatCOP(city.minimum_fare)}</TableCell>
            <TableCell className="text-right">{city.commission_percentage}%</TableCell>
            <TableCell>
              <Badge variant={city.is_active ? 'default' : 'secondary'}>
                {city.is_active ? 'Activa' : 'Inactiva'}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-6 md:p-10">
      <h1 className="text-3xl font-bold tracking-tight">{APP_NAME} · Administración</h1>
      <p className="mt-1 text-muted-foreground">Ciudades de operación y tarifas vigentes.</p>
      <Link
        href="/conductores"
        className="mt-6 inline-flex rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted"
      >
        Verificación de conductores →
      </Link>
      <Link
        href="/oportunidades"
        className="mt-6 ml-2 inline-flex rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted"
      >
        Oportunidades →
      </Link>
      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Ciudades</CardTitle>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando…</p>}>
            <CitiesTable />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
