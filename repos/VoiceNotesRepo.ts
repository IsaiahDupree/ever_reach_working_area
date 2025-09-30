import { KV } from '@/storage/AsyncStorageService';
import { VoiceNote } from '@/storage/types';

const PREFIX = 'voicenotes/';

export const VoiceNotesRepo = {
  async all(): Promise<VoiceNote[]> {
    const keys = await KV.keys(PREFIX);
    const rows = await Promise.all(keys.map(k => KV.get<VoiceNote>(k)));
    return (rows.filter(Boolean) as VoiceNote[]).sort((a, b) => b.createdAt - a.createdAt);
  },

  async upsert(voiceNote: VoiceNote): Promise<void> {
    await KV.set(PREFIX + voiceNote.id, voiceNote);
  },

  async get(id: string): Promise<VoiceNote | null> {
    return KV.get<VoiceNote>(PREFIX + id);
  },

  async remove(id: string): Promise<void> {
    await KV.remove(PREFIX + id);
  },

  async byPerson(personId: string): Promise<VoiceNote[]> {
    const all = await this.all();
    return all.filter(vn => vn.personId === personId);
  }
};