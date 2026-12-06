import { DRIVER_STATUS_LABELS, type DriverStatus } from '@facilito/shared';

import { Badge } from '@/components/ui/badge';

const VARIANTS = {
  pending_verification: 'secondary',
  active: 'default',
  rejected: 'destructive',
  suspended: 'outline',
} as const;

export function StatusBadge({ status }: { status: DriverStatus }) {
  return <Badge variant={VARIANTS[status]}>{DRIVER_STATUS_LABELS[status]}</Badge>;
}
