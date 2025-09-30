import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, router } from 'expo-router';
import { Users, CheckCircle, XCircle, ArrowLeft } from 'lucide-react-native';
import { usePeople } from '@/providers/PeopleProvider';

import { loadHistory, saveHistory } from '@/helpers/contactsImport';
import { pickOneNativeContact, pickLoopNativeContacts, showIosLimitedAccessPicker } from '@/helpers/nativePicker';
type ImportSessionState = 'idle' | 'running' | 'complete' | 'error';



type ImportHistoryEntry = {
  id: string;
  date: number;
  imported: number;
  total: number;
  status: 'success' | 'error';
  error?: string;
};

const MAX_HISTORY_ENTRIES = 5;

export default function ImportContactsScreen() {
  const insets = useSafeAreaInsets();
  const { people, addPerson } = usePeople();
  const [sessionState, setSessionState] = useState<ImportSessionState>('idle');
  const [progress, setProgress] = useState({ current: 0, total: 0, imported: 0 });
  const [importHistory, setImportHistory] = useState<ImportHistoryEntry[]>([]);

  const [nativeBusy, setNativeBusy] = useState<boolean>(false);

  useEffect(() => {
    (async () => {
      const hist = await loadHistory<ImportHistoryEntry[]>();
      setImportHistory(Array.isArray(hist) ? hist : []);
    })();

    return () => {
      setSessionState('idle');
    };
  }, []);

  const saveImportHistory = async (entry: ImportHistoryEntry) => {
    try {
      const newHistory = [entry, ...importHistory].slice(0, MAX_HISTORY_ENTRIES);
      setImportHistory(newHistory);
      await saveHistory(newHistory);
    } catch (error) {
      console.warn('Failed to save import history:', error);
    }
  };

  const resetSession = () => {
    setSessionState('idle');
    setProgress({ current: 0, total: 0, imported: 0 });
  };



  const handleDone = () => {
    resetSession();
    router.back();
  };

  const handlePickOne = async () => {
    setNativeBusy(true);
    try {
      const start = Date.now();
      const res = await pickOneNativeContact(people, (p) => Promise.resolve(addPerson(p)));
      const entry: ImportHistoryEntry = {
        id: start.toString(),
        date: start,
        imported: res.imported,
        total: res.total,
        status: res.errors ? 'error' : 'success',
        error: res.errors ? `1 error, ${res.duplicates} duplicates` : (res.duplicates ? `${res.duplicates} duplicates` : undefined),
      };
      await saveImportHistory(entry);
      setSessionState('complete');
      setProgress({ current: res.total, total: res.total, imported: res.imported });
    } finally { 
      setNativeBusy(false); 
    }
  };

  const handlePickMultiple = async () => {
    setNativeBusy(true);
    try {
      setSessionState('running');
      setProgress({ current: 0, total: 0, imported: 0 });
      const start = Date.now();
      const res = await pickLoopNativeContacts(
        people,
        (p) => Promise.resolve(addPerson(p)),
        (current, imported) => setProgress({ current, total: current, imported })
      );
      const entry: ImportHistoryEntry = {
        id: start.toString(),
        date: start,
        imported: res.imported,
        total: res.total,
        status: res.errors ? 'error' : 'success',
        error: res.errors || res.duplicates ? `${res.errors} errors, ${res.duplicates} duplicates` : undefined,
      };
      await saveImportHistory(entry);
      setSessionState('complete');
    } finally { 
      setNativeBusy(false); 
    }
  };

  const handleManageLimitedAccess = async () => {
    const ids = await showIosLimitedAccessPicker();
    if (ids.length === 0) return;
    // Optional: fetch those contacts and add (left out to keep lean; bulk flow can handle it)
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const renderImportHistory = () => {
    if (importHistory.length === 0) return null;

    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Recent Imports</Text>
        <View style={styles.historyContainer}>
          {importHistory.map((entry, index) => (
            <View key={entry.id} style={[
              styles.historyItem,
              index < importHistory.length - 1 && styles.historyItemBorder
            ]}>
              <View style={styles.historyLeft}>
                {entry.status === 'success' ? (
                  <CheckCircle size={16} color="#10B981" />
                ) : (
                  <XCircle size={16} color="#EF4444" />
                )}
                <View style={styles.historyText}>
                  <Text style={styles.historyLabel}>
                    {entry.status === 'success' 
                      ? `${entry.imported} contact${entry.imported === 1 ? '' : 's'} imported`
                      : 'Import failed'
                    }
                  </Text>
                  <Text style={styles.historySubtitle}>
                    {formatDate(entry.date)} • {entry.total} total contacts
                  </Text>
                  {entry.error && (
                    <Text style={styles.historyError}>{entry.error}</Text>
                  )}
                </View>
              </View>
            </View>
          ))}
        </View>
      </View>
    );
  };

  const renderContent = () => {
    if (sessionState === 'running') {
      return (
        <View style={styles.progressContainer}>
          <ActivityIndicator size="large" color="#000000" />
          <Text style={styles.progressTitle}>Importing Contacts</Text>
          <Text style={styles.progressText}>
            Processing {progress.current} of {progress.total} contacts
          </Text>
          <Text style={styles.progressSubtext}>
            {progress.imported} new contacts imported
          </Text>
          <View style={styles.progressBar}>
            <View 
              style={[
                styles.progressFill, 
                { width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 0}%` }
              ]} 
            />
          </View>
          <TouchableOpacity
            testID="cancelImport"
            style={[styles.secondaryButton, styles.cancelButton]}
            onPress={() => {}}
          >
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <View style={styles.iconContainer}>
            <Users size={48} color="#000000" />
          </View>
          
          <Text style={styles.title}>Import Contacts</Text>
          <Text style={styles.description}>
            {Platform.OS === 'web' 
              ? 'Contact import is only available on mobile devices. Please use the mobile app to import your contacts.'
              : 'Import contacts from your phone\'s address book. We\'ll skip duplicates and only add new contacts.'
            }
          </Text>

          {sessionState === 'complete' ? (
            <View style={styles.successContainer}>
              <CheckCircle size={32} color="#10B981" />
              <Text style={styles.successTitle}>Import Complete!</Text>
              <Text style={styles.successText}>
                {progress.imported} new contact{progress.imported === 1 ? '' : 's'} added to your list.
              </Text>
            </View>
          ) : sessionState === 'error' ? (
            <View style={styles.errorContainer}>
              <XCircle size={32} color="#EF4444" />
              <Text style={styles.errorTitle}>Import Failed</Text>
              <Text style={styles.errorText}>
                {Platform.OS === 'web' 
                  ? 'Contact import is not supported on web. Please use the mobile app.'
                  : 'Something went wrong. Please try again.'
                }
              </Text>
            </View>
          ) : null}



          {Platform.OS !== 'web' && (
            <>
              <TouchableOpacity
                testID="pickOneContact"
                style={[styles.primaryButton, styles.nativeButton, { opacity: nativeBusy ? 0.6 : 1 }]}
                onPress={handlePickOne}
                disabled={nativeBusy}
              >
                <Text style={styles.primaryButtonText}>Pick From Contacts (Native)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="pickMultipleContacts"
                style={[styles.secondaryButton, styles.nativeButton, { opacity: nativeBusy ? 0.6 : 1 }]}
                onPress={handlePickMultiple}
                disabled={nativeBusy}
              >
                <Text style={styles.secondaryButtonText}>Pick Multiple (Keep Picking)</Text>
              </TouchableOpacity>

              {Platform.OS === 'ios' && (
                <TouchableOpacity
                  testID="manageLimitedAccess"
                  style={styles.secondaryButton}
                  onPress={handleManageLimitedAccess}
                >
                  <Text style={styles.secondaryButtonText}>Manage Limited Access (iOS 18)</Text>
                </TouchableOpacity>
              )}
            </>
          )}


          {(sessionState === 'complete' || sessionState === 'error') && (
            <TouchableOpacity testID="importDone" style={styles.secondaryButton} onPress={handleDone}>
              <Text style={styles.secondaryButtonText}>Done</Text>
            </TouchableOpacity>
          )}

          {renderImportHistory()}
        </View>
      </ScrollView>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Stack.Screen 
        options={{
          title: 'Import Contacts',
          headerShown: true,
          headerLeft: () => (
            <TouchableOpacity testID="importBack" onPress={() => router.back()} style={styles.backButton}>
              <ArrowLeft size={24} color="#000000" />
            </TouchableOpacity>
          ),
        }} 
      />
      {renderContent()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  backButton: {
    padding: 8,
    marginLeft: -8,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 24,
    alignItems: 'center',
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#000000',
    textAlign: 'center',
    marginBottom: 12,
  },
  description: {
    fontSize: 16,
    color: '#666666',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
  },
  progressContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  progressTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#000000',
    marginTop: 16,
    marginBottom: 8,
  },
  progressText: {
    fontSize: 16,
    color: '#666666',
    marginBottom: 4,
  },
  progressSubtext: {
    fontSize: 14,
    color: '#10B981',
    marginBottom: 24,
  },
  progressBar: {
    width: '100%',
    height: 4,
    backgroundColor: '#E5E5E5',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#000000',
  },
  successContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  successTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#10B981',
    marginTop: 12,
    marginBottom: 8,
  },
  successText: {
    fontSize: 16,
    color: '#666666',
    textAlign: 'center',
  },
  errorContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#EF4444',
    marginTop: 12,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 16,
    color: '#666666',
    textAlign: 'center',
  },
  primaryButton: {
    backgroundColor: '#000000',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
    marginBottom: 12,
    minWidth: 200,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  secondaryButton: {
    backgroundColor: 'transparent',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
    marginBottom: 32,
    minWidth: 200,
  },
  secondaryButtonText: {
    color: '#666666',
    fontSize: 16,
    fontWeight: '500',
    textAlign: 'center',
  },
  section: {
    width: '100%',
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#999999',
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  historyContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
  },
  historyItem: {
    padding: 16,
  },
  historyItemBorder: {
    borderBottomWidth: 0.5,
    borderBottomColor: '#E5E5E5',
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  historyText: {
    flex: 1,
  },
  historyLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#000000',
    marginBottom: 4,
  },
  historySubtitle: {
    fontSize: 12,
    color: '#666666',
  },
  historyError: {
    fontSize: 12,
    color: '#EF4444',
    marginTop: 4,
  },
  disabledButton: {
    backgroundColor: '#E5E5E5',
  },
  disabledButtonText: {
    color: '#999999',
  },

  cancelButton: {
    marginTop: 8,
  },
  nativeButton: {
    marginTop: 8,
  },
});