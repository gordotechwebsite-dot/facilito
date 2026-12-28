'use server';

import { revalidatePath } from 'next/cache';

import { getAdmin } from '@/lib/auth';

export async function createCampaign(_prev: string | null, formData: FormData) {
  const admin = await getAdmin();
  if (!admin) return 'Tu sesión expiró. Vuelve a ingresar.';

  const title = String(formData.get('title') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim() || null;
  const cityId = String(formData.get('city_id') ?? '') || null;
  const targetRides = Number(formData.get('target_rides'));
  const bonusAmount = Number(formData.get('bonus_amount'));
  const startsAt = new Date(`${formData.get('starts_at')}T00:00:00-05:00`);
  const endsAt = new Date(`${formData.get('ends_at')}T23:59:59-05:00`);

  if (title.length < 3) return 'Escribe un nombre de al menos 3 letras.';
  if (!Number.isInteger(targetRides) || targetRides < 1)
    return 'La meta debe ser de 1 viaje o más.';
  if (!(bonusAmount > 0)) return 'El premio debe ser mayor que $0.';
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt)
    return 'La fecha de fin debe ser posterior a la de inicio.';

  const { error } = await admin.supabase.from('driver_bonus_campaigns').insert({
    title,
    description,
    city_id: cityId,
    target_rides: targetRides,
    bonus_amount: bonusAmount,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
  });
  if (error) return error.message;
  revalidatePath('/oportunidades');
  return null;
}

export async function toggleCampaign(formData: FormData) {
  const admin = await getAdmin();
  if (!admin) return;
  await admin.supabase
    .from('driver_bonus_campaigns')
    .update({ is_active: formData.get('active') === 'true' })
    .eq('id', String(formData.get('id')));
  revalidatePath('/oportunidades');
}
