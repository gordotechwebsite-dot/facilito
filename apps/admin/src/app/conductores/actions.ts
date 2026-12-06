'use server';

import { redirect } from 'next/navigation';

import { adminDriverReviewSchema, DRIVER_VERIFICATION_CHECKLIST } from '@facilito/shared';

import { getAdmin } from '@/lib/auth';

export async function reviewDriver(_prev: string | null, formData: FormData) {
  const admin = await getAdmin();
  if (!admin) return 'Tu sesión expiró. Vuelve a ingresar.';

  const parsed = adminDriverReviewSchema.safeParse({
    driver_id: formData.get('driver_id'),
    status: formData.get('status'),
    reason: String(formData.get('reason') ?? '').trim() || undefined,
    checklist: Object.fromEntries(
      DRIVER_VERIFICATION_CHECKLIST.map(({ key }) => [key, formData.get(key) === 'on']),
    ),
  });
  if (!parsed.success) return parsed.error.issues[0]?.message ?? 'Datos inválidos';

  const { driver_id, status, reason, checklist } = parsed.data;
  const { error } = await admin.supabase.rpc('admin_review_driver', {
    p_driver_id: driver_id,
    p_status: status,
    p_reason: reason,
    p_checklist: checklist,
  });
  if (error) return error.message;
  redirect('/conductores');
}
