import { useState, useEffect, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import createContextHook from '@nkzw/create-context-hook';

interface VoiceNote {
  id: string;
  personId: string;
  audioUrl: string;
  transcript?: string;
  duration: number;
  createdAt: string;
  contextScope?: 'about_person' | 'about_me';
  extractedInterests?: string[];
}

interface VoiceNotesContextType {
  voiceNotes: VoiceNote[];
  addVoiceNote: (note: Omit<VoiceNote, 'id' | 'createdAt'>) => void;
  deleteVoiceNote: (id: string) => void;
}

const STORAGE_KEY = '@crm_voice_notes';

export const [VoiceNotesProvider, useVoiceNotes] = createContextHook<VoiceNotesContextType>(() => {
  const [voiceNotes, setVoiceNotes] = useState<VoiceNote[]>([]);

  const loadVoiceNotes = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            setVoiceNotes(parsed);
          } else {
            console.warn('Invalid voice notes data format, resetting to empty array');
            setVoiceNotes([]);
            await AsyncStorage.removeItem(STORAGE_KEY);
          }
        } catch (parseError) {
          console.error('Failed to parse voice notes JSON, resetting:', parseError);
          setVoiceNotes([]);
          await AsyncStorage.removeItem(STORAGE_KEY);
        }
      }
    } catch (error) {
      console.error('Failed to load voice notes:', error);
    }
  }, []);

  useEffect(() => {
    loadVoiceNotes();
  }, [loadVoiceNotes]);

  const saveVoiceNotes = useCallback(async (notes: VoiceNote[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
      setVoiceNotes(notes);
    } catch (error) {
      console.error('Failed to save voice notes:', error);
    }
  }, []);

  const addVoiceNote = useCallback((note: Omit<VoiceNote, 'id' | 'createdAt'>) => {
    const newNote: VoiceNote = {
      ...note,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
    };
    saveVoiceNotes([...voiceNotes, newNote]);
  }, [voiceNotes, saveVoiceNotes]);

  const deleteVoiceNote = useCallback((id: string) => {
    saveVoiceNotes(voiceNotes.filter(n => n.id !== id));
  }, [voiceNotes, saveVoiceNotes]);

  return useMemo(() => ({
    voiceNotes,
    addVoiceNote,
    deleteVoiceNote,
  }), [voiceNotes, addVoiceNote, deleteVoiceNote]);
});