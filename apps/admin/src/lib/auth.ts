import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';

/** Sesión del administrador o `null`. Úsalo dentro de cada página y Server Action. */
export async function getAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', user.id)
    .maybeSingle();
  if (profile?.role !== 'admin') return null;
  return { supabase, user, profile };
}

export async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) redirect('/login');
  return admin;
}
