import * as Contacts from 'expo-contacts';
import { normalizeEmail, normalizePhone } from '@/helpers/contactsImport';
import { Person } from '@/storage/types';

export function buildExistingLookups(people: Person[]) {
  const emails = new Set<string>();
  const phones = new Set<string>();
  const names = new Set<string>();
  for (const p of people) {
    (p.emails ?? []).forEach(e => e && emails.add(normalizeEmail(e)));
    (p.phones ?? []).forEach(ph => ph && phones.add(normalizePhone(ph)));
    if (p.fullName) names.add(p.fullName.trim().toLowerCase());
  }
  return { emails, phones, names };
}

export function mapContactToPerson(c: Contacts.Contact): Person | null {
  const fullName =
    c.name?.trim() || `${(c as any).firstName ?? ''} ${(c as any).lastName ?? ''}`.trim();

  const emails = ((c as any).emails ?? [])
    .map((e: any) => (typeof e === 'string' ? e : e?.email))
    .filter(Boolean)
    .map((e: string) => normalizeEmail(e));

  const phones = ((c as any).phoneNumbers ?? [])
    .map((p: any) => (typeof p === 'string' ? p : p?.number))
    .filter(Boolean)
    .map((p: string) => normalizePhone(p));

  if (!fullName && !emails.length && !phones.length) return null;

  return {
    id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
    name: fullName || (emails[0] ?? phones[0] ?? 'Unknown'),
    fullName: fullName || '',
    emails: emails.length ? emails : undefined,
    phones: phones.length ? phones : undefined,
    company: typeof (c as any).company === 'string' ? (c as any).company : undefined,
    createdAt: Date.now(),
  };
}

export function isDuplicate(p: Person, lookups: ReturnType<typeof buildExistingLookups>) {
  const emailDup = (p.emails ?? []).some(e => lookups.emails.has(normalizeEmail(e)));
  const phoneDup = (p.phones ?? []).some(ph => lookups.phones.has(normalizePhone(ph)));
  const nameDup = !p.emails?.length && !p.phones?.length &&
                  p.fullName && lookups.names.has(p.fullName.toLowerCase());
  return emailDup || phoneDup || nameDup;
}

export function updateLookups(p: Person, lookups: ReturnType<typeof buildExistingLookups>) {
  (p.emails ?? []).forEach(e => e && lookups.emails.add(normalizeEmail(e)));
  (p.phones ?? []).forEach(ph => ph && lookups.phones.add(normalizePhone(ph)));
  if (p.fullName) lookups.names.add(p.fullName.toLowerCase());
}