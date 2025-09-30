import * as Contacts from 'expo-contacts';
import { Alert, Platform } from 'react-native';
import { mapContactToPerson, buildExistingLookups, isDuplicate, updateLookups } from './nativeContactUtils';
import { Person } from '@/storage/types';

type ImportResult = { imported: number; total: number; duplicates: number; errors: number };

async function ensureAndroidPermission() {
  if (Platform.OS !== 'android') return true;
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('Contacts permission required', 'Enable contacts permission to pick from your address book.');
    return false;
  }
  return true;
}

export async function pickOneNativeContact(
  existingPeople: Person[],
  addPerson: (p: Omit<Person, 'id'>) => Promise<void>
): Promise<ImportResult> {
  const ok = await ensureAndroidPermission();
  if (!ok) return { imported: 0, total: 0, duplicates: 0, errors: 1 };

  const picked = await Contacts.presentContactPickerAsync().catch(() => null);
  if (!picked) return { imported: 0, total: 0, duplicates: 0, errors: 0 }; // user cancelled

  const mapped = mapContactToPerson(picked as any);
  if (!mapped) return { imported: 0, total: 1, duplicates: 0, errors: 1 };

  const lookups = buildExistingLookups(existingPeople);
  if (isDuplicate(mapped, lookups)) return { imported: 0, total: 1, duplicates: 1, errors: 0 };

  const { id, ...personWithoutId } = mapped;
  await addPerson(personWithoutId);
  return { imported: 1, total: 1, duplicates: 0, errors: 0 };
}

/** Opens the picker repeatedly until the user cancels. */
export async function pickLoopNativeContacts(
  existingPeople: Person[],
  addPerson: (p: Omit<Person, 'id'>) => Promise<void>,
  onProgress?: (current: number, imported: number) => void
): Promise<ImportResult> {
  const ok = await ensureAndroidPermission();
  if (!ok) return { imported: 0, total: 0, duplicates: 0, errors: 1 };

  let imported = 0, total = 0, duplicates = 0, errors = 0;
  const lookups = buildExistingLookups(existingPeople);

  while (true) {
    const contact = await Contacts.presentContactPickerAsync().catch(() => null);
    if (!contact) break; // cancel

    total += 1;
    const mapped = mapContactToPerson(contact as any);
    if (!mapped) { errors += 1; onProgress?.(total, imported); continue; }

    if (isDuplicate(mapped, lookups)) {
      duplicates += 1;
      onProgress?.(total, imported);
      continue;
    }

    const { id, ...personWithoutId } = mapped;
    await addPerson(personWithoutId);
    updateLookups(mapped, lookups);
    imported += 1;
    onProgress?.(total, imported);
  }

  return { imported, total, duplicates, errors };
}

/** iOS 18+ Limited Access picker – lets user grant more specific contacts. */
export async function showIosLimitedAccessPicker(): Promise<string[]> {
  if (Platform.OS !== 'ios') return [];
  try {
    const fn: any = (Contacts as any).presentAccessPickerAsync;
    if (typeof fn !== 'function') return [];
    const ids: string[] = await fn();
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}