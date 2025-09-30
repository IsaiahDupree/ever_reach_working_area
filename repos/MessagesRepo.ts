import { KV } from '@/storage/AsyncStorageService';
import { Message } from '@/storage/types';

const PREFIX = 'messages/';

export const MessagesRepo = {
  async byPerson(personId: string): Promise<Message[]> {
    const keys = await KV.keys(PREFIX);
    const all = (await Promise.all(keys.map(k => KV.get<Message>(k)))).filter(Boolean) as Message[];
    return all.filter(m => m.personId === personId).sort((a, b) => a.createdAt - b.createdAt);
  },

  async upsert(message: Message): Promise<void> {
    await KV.set(PREFIX + message.id, message);
  },

  async get(id: string): Promise<Message | null> {
    return KV.get<Message>(PREFIX + id);
  },

  async remove(id: string): Promise<void> {
    await KV.remove(PREFIX + id);
  },

  async all(): Promise<Message[]> {
    const keys = await KV.keys(PREFIX);
    const rows = await Promise.all(keys.map(k => KV.get<Message>(k)));
    return (rows.filter(Boolean) as Message[]).sort((a, b) => b.createdAt - a.createdAt);
  }
};