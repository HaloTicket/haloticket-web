import { getCachedUserProfile } from "./userApi";

function storageKey() {
  const user = getCachedUserProfile();
  const id = user?.id || user?.keycloakId;
  return id ? "organizer-event:new-draft:" + id : null;
}

export function getEventDraftKey() {
  const generated = crypto.randomUUID();
  try {
    const key = storageKey();
    if (!key) return generated;
    const previous = localStorage.getItem(key);
    if (previous) return previous;
    localStorage.setItem(key, generated);
  } catch {
    // Saving is still possible when browser storage is unavailable.
  }
  return generated;
}

export function clearEventDraftKey(draftKey?: string) {
  if (!draftKey) return;
  try {
    const key = storageKey();
    if (key && localStorage.getItem(key) === draftKey) localStorage.removeItem(key);
  } catch {
    // No stored key to clear.
  }
}
