import { KV } from '@/storage/AsyncStorageService';
import { Person } from '@/storage/types';

const PREFIX = 'people/';

export const PeopleRepo = {
  async all(): Promise<Person[]> {
    const keys = await KV.keys(PREFIX);
    const rows = await Promise.all(keys.map(k => KV.get<Person>(k)));
    return rows.filter(Boolean) as Person[];
  },

  async upsert(person: Person): Promise<void> {
    console.log('PeopleRepo: Upserting person:', person.fullName, 'with ID:', person.id);
    try {
      await KV.set(PREFIX + person.id, person);
      console.log('PeopleRepo: Person upserted successfully');
    } catch (error) {
      console.error('PeopleRepo: Failed to upsert person:', error);
      throw error;
    }
  },

  async get(id: string): Promise<Person | null> {
    return KV.get<Person>(PREFIX + id);
  },

  async remove(id: string): Promise<void> {
    await KV.remove(PREFIX + id);
  },

  async findByEmail(email: string): Promise<Person[]> {
    const all = await this.all();
    return all.filter(p => p.emails?.includes(email));
  },

  async findByPhone(phone: string): Promise<Person[]> {
    const all = await this.all();
    return all.filter(p => p.phones?.includes(phone));
  }
};