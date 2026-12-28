import Link from 'next/link';

import { formatCOP } from '@facilito/shared';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

import { toggleCampaign } from './actions';
import { CampaignForm } from './campaign-form';

export default async function OpportunitiesPage() {
  const { supabase } = await requireAdmin();
  const [{ data: campaigns, error }, { data: cities }, { data: awards }] = await Promise.all([
    supabase
      .from('driver_bonus_campaigns')
      .select(
        'id, title, target_rides, bonus_amount, starts_at, ends_at, is_active, city:cities(name)',
      )
      .order('ends_at', { ascending: false }),
    supabase.from('cities').select('id, name').eq('is_active', true).order('name'),
    supabase.from('driver_bonus_awards').select('campaign_id'),
  ]);
  const awarded = new Map<string, number>();
  for (const a of awards ?? []) awarded.set(a.campaign_id, (awarded.get(a.campaign_id) ?? 0) + 1);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-6 md:p-10">
      <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
        ← Inicio
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Oportunidades</h1>
      <p className="mt-1 text-muted-foreground">
        Metas de viajes para conductores. Al cumplirlas, el premio se suma solo a sus créditos.
      </p>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Nueva oportunidad</CardTitle>
        </CardHeader>
        <CardContent>
          <CampaignForm cities={cities ?? []} />
        </CardContent>
      </Card>

      <Card className="mt-8">
        <CardContent>
          {error ? (
            <p className="text-sm text-destructive">No se pudieron cargar: {error.message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Ciudad</TableHead>
                  <TableHead className="text-right">Meta</TableHead>
                  <TableHead className="text-right">Premio</TableHead>
                  <TableHead>Vigencia</TableHead>
                  <TableHead className="text-right">Ganadores</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(campaigns ?? []).map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.title}</TableCell>
                    <TableCell>{c.city?.name ?? 'Todas'}</TableCell>
                    <TableCell className="text-right">{c.target_rides} viajes</TableCell>
                    <TableCell className="text-right">
                      {formatCOP(Number(c.bonus_amount))}
                    </TableCell>
                    <TableCell className="text-xs">
                      {formatDateTime(c.starts_at)} → {formatDateTime(c.ends_at)}
                    </TableCell>
                    <TableCell className="text-right">{awarded.get(c.id) ?? 0}</TableCell>
                    <TableCell>
                      <form action={toggleCampaign} className="flex items-center gap-2">
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="active" value={String(!c.is_active)} />
                        <Badge variant={c.is_active ? 'default' : 'secondary'}>
                          {c.is_active ? 'Activa' : 'Pausada'}
                        </Badge>
                        <Button type="submit" variant="ghost" size="xs">
                          {c.is_active ? 'Pausar' : 'Activar'}
                        </Button>
                      </form>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
