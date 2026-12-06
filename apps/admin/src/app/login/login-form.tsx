'use client';

import { useActionState } from 'react';

import { Button } from '@/components/ui/button';

import { signIn } from './actions';

const inputClass =
  'h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

export function LoginForm() {
  const [error, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="grid gap-4">
      <label className="grid gap-1.5 text-sm">
        Correo
        <input name="email" type="email" autoComplete="email" required className={inputClass} />
      </label>
      <label className="grid gap-1.5 text-sm">
        Contraseña
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </label>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  );
}
