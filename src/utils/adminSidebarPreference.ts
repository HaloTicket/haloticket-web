import { useSyncExternalStore } from 'react';

const key = 'haloticket_admin_sidebar_collapsed';
const changed = 'admin-sidebar-preference-changed';

function subscribe(callback: () => void) {
  window.addEventListener(changed, callback);
  window.addEventListener('storage', callback);
  return () => { window.removeEventListener(changed, callback); window.removeEventListener('storage', callback); };
}
function read() {
  try { return localStorage.getItem(key) === 'true'; } catch { return false; }
}

export function setAdminSidebarCollapsed(value: boolean) {
  try {
    localStorage.setItem(key, String(value));
    window.dispatchEvent(new Event(changed));
    return true;
  } catch { return false; }
}

export function useAdminSidebarCollapsed() {
  return useSyncExternalStore(subscribe, read, () => false);
}
