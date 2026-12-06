'use client';

import { useActionState, useState } from 'react';

import type { DriverStatus } from '@facilito/shared';

import { Button } from '@/components/ui/button';

import { reviewDriver } from '../actions';

interface Item {
  key: string;
  label: string;
  checked: boolean;
}

export function ReviewForm({
  driverId,
  status,
  items,
}: {
  driverId: string;
  status: DriverStatus;
  items: Item[];
}) {
  const [error, action, pending] = useActionState(reviewDriver, null);
  const [checked, setChecked] = useState(() =>
    Object.fromEntries(items.map((i) => [i.key, i.checked])),
  );
  const [reason, setReason] = useState('');
  const allChecked = items.every((i) => checked[i.key]);
  const hasReason = reason.trim().length > 0;

  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="driver_id" value={driverId} />
      <fieldset className="grid gap-3">
        {items.map((item) => (
          <label key={item.key} className="flex items-start gap-3 text-sm leading-snug">
            <input
              type="checkbox"
              name={item.key}
              checked={checked[item.key] ?? false}
              onChange={(e) => setChecked((c) => ({ ...c, [item.key]: e.target.checked }))}
              className="mt-0.5 size-4 shrink-0 accent-foreground"
            />
            {item.label}
          </label>
        ))}
      </fieldset>

      <label className="grid gap-1.5 text-sm">
        Motivo (obligatorio para rechazar o suspender)
        <textarea
          name="reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={500}
          className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </label>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="grid gap-2">
        <Button
          type="submit"
          name="status"
          value="active"
          size="lg"
          disabled={pending || !allChecked || status === 'active'}
        >
          Aprobar conductor
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="submit"
            name="status"
            value="rejected"
            variant="outline"
            disabled={pending || !hasReason || status === 'rejected'}
          >
            Rechazar
          </Button>
          <Button
            type="submit"
            name="status"
            value="suspended"
            variant="destructive"
            disabled={pending || !hasReason || status === 'suspended'}
          >
            Suspender
          </Button>
        </div>
        {!allChecked ? (
          <p className="text-xs text-muted-foreground">
            Para aprobar, marca las {items.length} verificaciones.
          </p>
        ) : null}
      </div>
    </form>
  );
}
