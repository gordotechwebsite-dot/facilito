/** Una solicitud rechazada o vencida se le vuelve a ofrecer al conductor después de este tiempo. */
const REOFFER_MS = 60_000;

const dismissed = new Map<string, number>();

export function dismissRide(id: string) {
  dismissed.set(id, Date.now());
}

export function isRideDismissed(id: string) {
  const at = dismissed.get(id);
  return at != null && Date.now() - at < REOFFER_MS;
}

/** Si el inicio del conductor está en pantalla, allí se muestra la solicitud. */
export const driverHome = { focused: false };
