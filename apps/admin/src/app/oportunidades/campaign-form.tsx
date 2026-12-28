'use client';

import { useActionState } from 'react';

import { Button } from '@/components/ui/button';

import { createCampaign } from './actions';

const input =
  'w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

export function CampaignForm({ cities }: { cities: { id: string; name: string }[] }) {
  const [error, action, pending] = useActionState(createCampaign, null);
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <label className="grid gap-1.5 text-sm">
        Nombre
        <input name="title" required maxLength={80} placeholder="Meta semanal" className={input} />
      </label>
      <label className="grid gap-1.5 text-sm">
        Ciudad
        <select name="city_id" className={input} defaultValue="">
          <option value="">Todas las ciudades</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm md:col-span-2">
        Descripción (opcional)
        <input
          name="description"
          maxLength={300}
          placeholder="Completa 20 viajes esta semana."
          className={input}
        />
      </label>
      <label className="grid gap-1.5 text-sm">
        Viajes para cumplir la meta
        <input name="target_rides" type="number" min={1} max={1000} required className={input} />
      </label>
      <label className="grid gap-1.5 text-sm">
        Premio en créditos (COP)
        <input name="bonus_amount" type="number" min={100} step={100} required className={input} />
      </label>
      <label className="grid gap-1.5 text-sm">
        Desde
        <input name="starts_at" type="date" required className={input} />
      </label>
      <label className="grid gap-1.5 text-sm">
        Hasta (incluido)
        <input name="ends_at" type="date" required className={input} />
      </label>
      {error ? <p className="text-sm text-destructive md:col-span-2">{error}</p> : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? 'Guardando…' : 'Crear oportunidad'}
        </Button>
      </div>
    </form>
  );
}
