/**
 * Contacts integration. Kept intentionally minimal for MVP:
 *  - resolve a phone number → PublicUser via the backend directory.
 *
 * Real implementations may scan the device address book (with permission)
 * and batch-check which numbers are registered.
 */

import type { PublicUser } from '@apm/shared';
import { api } from '@/services/apiClient';

export async function lookupContactByPhone(phone: string): Promise<PublicUser | null> {
  try {
    return await api.get<PublicUser>(`/api/directory/lookup?phone=${encodeURIComponent(phone)}`, { auth: true });
  } catch {
    return null;
  }
}
