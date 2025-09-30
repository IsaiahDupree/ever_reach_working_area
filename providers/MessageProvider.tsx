import { useState, useCallback, useMemo, useEffect } from 'react';
import createContextHook from '@nkzw/create-context-hook';
import { GeneratedMessage, MessageStatus, MessageGoal } from '@/types/message';
import { DEFAULT_MESSAGE_GOALS } from '@/constants/messageGoals';
import { KV } from '@/storage/AsyncStorageService';

interface MessageContextType {
  messages: GeneratedMessage[];
  customGoals: MessageGoal[];
  addMessage: (message: Omit<GeneratedMessage, 'id' | 'createdAt' | 'updatedAt'>) => string;
  updateMessage: (id: string, updates: Partial<GeneratedMessage>) => void;
  updateMessageStatus: (id: string, status: MessageStatus) => void;
  getMessage: (id: string) => GeneratedMessage | undefined;
  getMessagesByContact: (contactId: string) => GeneratedMessage[];
  addCustomGoal: (goal: Omit<MessageGoal, 'id' | 'isCustom'>) => void;
  getAllGoals: () => MessageGoal[];
}

const MESSAGES_PREFIX = 'messages/';
const CUSTOM_GOALS_KEY = 'settings/customGoals';

export const [MessageProvider, useMessages] = createContextHook<MessageContextType>(() => {
  const [messages, setMessages] = useState<GeneratedMessage[]>([]);
  const [customGoals, setCustomGoals] = useState<MessageGoal[]>([]);

  // Load data on initialization
  const loadData = useCallback(async () => {
    try {
      // Load messages
      const messageKeys = await KV.keys(MESSAGES_PREFIX);
      const messagePromises = messageKeys.map(key => KV.get<GeneratedMessage>(key));
      const messageResults = await Promise.all(messagePromises);
      const loadedMessages = messageResults.filter(Boolean) as GeneratedMessage[];
      setMessages(loadedMessages.sort((a, b) => b.createdAt - a.createdAt));
      
      // Load custom goals
      const goalsData = await KV.get<MessageGoal[]>(CUSTOM_GOALS_KEY);
      if (goalsData) {
        setCustomGoals(goalsData);
      }
    } catch (error) {
      console.error('Failed to load message data:', error);
    }
  }, []);

  // Save individual message to storage
  const saveMessage = useCallback(async (message: GeneratedMessage) => {
    try {
      await KV.set(MESSAGES_PREFIX + message.id, message);
    } catch (error) {
      console.error('Failed to save message:', error);
    }
  }, []);

  // Save custom goals to storage
  const saveCustomGoals = useCallback(async (newGoals: MessageGoal[]) => {
    try {
      await KV.set(CUSTOM_GOALS_KEY, newGoals);
      setCustomGoals(newGoals);
    } catch (error) {
      console.error('Failed to save custom goals:', error);
    }
  }, []);

  // Initialize data loading
  useEffect(() => {
    loadData();
  }, [loadData]);

  const addMessage = useCallback((messageData: Omit<GeneratedMessage, 'id' | 'createdAt' | 'updatedAt'>): string => {
    const newMessage: GeneratedMessage = {
      ...messageData,
      id: Date.now().toString(),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    
    saveMessage(newMessage);
    setMessages(prev => [newMessage, ...prev]);
    return newMessage.id;
  }, [saveMessage]);

  const updateMessage = useCallback((id: string, updates: Partial<GeneratedMessage>) => {
    const existingMessage = messages.find(msg => msg.id === id);
    if (existingMessage) {
      const updatedMessage = { ...existingMessage, ...updates, updatedAt: Date.now() };
      saveMessage(updatedMessage);
      setMessages(prev => prev.map(msg => msg.id === id ? updatedMessage : msg));
    }
  }, [messages, saveMessage]);

  const updateMessageStatus = useCallback((id: string, status: MessageStatus) => {
    updateMessage(id, { status });
  }, [updateMessage]);

  const getMessage = useCallback((id: string): GeneratedMessage | undefined => {
    return messages.find(msg => msg.id === id);
  }, [messages]);

  const getMessagesByContact = useCallback((contactId: string): GeneratedMessage[] => {
    return messages.filter(msg => msg.contactId === contactId);
  }, [messages]);

  const addCustomGoal = useCallback((goalData: Omit<MessageGoal, 'id' | 'isCustom'>) => {
    const newGoal: MessageGoal = {
      ...goalData,
      id: `custom_${Date.now()}`,
      isCustom: true
    };
    
    const updatedGoals = [...customGoals, newGoal];
    saveCustomGoals(updatedGoals);
  }, [customGoals, saveCustomGoals]);

  const getAllGoals = useCallback((): MessageGoal[] => {
    return [...DEFAULT_MESSAGE_GOALS, ...customGoals];
  }, [customGoals]);

  return useMemo(() => ({
    messages,
    customGoals,
    addMessage,
    updateMessage,
    updateMessageStatus,
    getMessage,
    getMessagesByContact,
    addCustomGoal,
    getAllGoals
  }), [
    messages,
    customGoals,
    addMessage,
    updateMessage,
    updateMessageStatus,
    getMessage,
    getMessagesByContact,
    addCustomGoal,
    getAllGoals
  ]);
});