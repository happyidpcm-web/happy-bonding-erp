// Keep drafts, signatures and offline work isolated even across separate logins.
export function organizationStorageKey(key: string) {
  try {
    const payload = JSON.parse(atob((localStorage.getItem('hb_erp_token') || '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return `${key}:${payload.userId}:${payload.organizationId}`;
  } catch { return `${key}:signed-out`; }
}
export const organizationStorage = {
  getItem(key: string) { return localStorage.getItem(organizationStorageKey(key)); },
  setItem(key: string, value: string) { localStorage.setItem(organizationStorageKey(key), value); },
  removeItem(key: string) { localStorage.removeItem(organizationStorageKey(key)); },
};
