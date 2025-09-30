import React from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Calendar, MapPin, Users, Plus } from "lucide-react-native";

export default function EventsScreen() {
  const insets = useSafeAreaInsets();
  const events = [
    {
      id: '1',
      title: 'Tech Meetup',
      type: 'meetup',
      date: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      location: 'Downtown Conference Center',
      attendees: 3,
      tags: ['networking', 'tech'],
    },
    {
      id: '2',
      title: 'Coffee with Sarah',
      type: 'casual',
      date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      location: 'Blue Bottle Coffee',
      attendees: 1,
      tags: ['1-on-1', 'casual'],
    },
    {
      id: '3',
      title: 'Product Launch Party',
      type: 'conference',
      date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      location: 'Innovation Hub',
      attendees: 25,
      tags: ['launch', 'celebration'],
    },
  ];

  const getEventTypeColor = (type: string) => {
    switch (type) {
      case 'conference': return '#4ECDC4';
      case 'meetup': return '#FFD93D';
      case 'casual': return '#95E1D3';
      default: return '#999999';
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Upcoming Events</Text>
        <TouchableOpacity style={styles.addButton}>
          <Plus size={20} color="#FFFFFF" />
          <Text style={styles.addButtonText}>Add Event</Text>
        </TouchableOpacity>
      </View>

      {events.map(event => (
        <TouchableOpacity key={event.id} style={styles.eventCard}>
          <View style={styles.eventHeader}>
            <View style={[styles.eventTypeIndicator, { backgroundColor: getEventTypeColor(event.type) }]} />
            <View style={styles.eventInfo}>
              <Text style={styles.eventTitle}>{event.title}</Text>
              <View style={styles.eventMeta}>
                <View style={styles.metaItem}>
                  <Calendar size={14} color="#666666" />
                  <Text style={styles.metaText}>
                    {event.date.toLocaleDateString('en', { month: 'short', day: 'numeric' })}
                  </Text>
                </View>
                <View style={styles.metaItem}>
                  <MapPin size={14} color="#666666" />
                  <Text style={styles.metaText} numberOfLines={1}>
                    {event.location}
                  </Text>
                </View>
                <View style={styles.metaItem}>
                  <Users size={14} color="#666666" />
                  <Text style={styles.metaText}>{event.attendees}</Text>
                </View>
              </View>
            </View>
          </View>
          
          <View style={styles.eventTags}>
            {event.tags.map((tag, index) => (
              <View key={index} style={styles.tag}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </View>

          <View style={styles.eventActions}>
            <TouchableOpacity style={styles.actionButton}>
              <Text style={styles.actionButtonText}>View Attendees</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton}>
              <Text style={styles.actionButtonText}>Add Note</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  scrollView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#000000',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#000000',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },
  eventCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  eventHeader: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  eventTypeIndicator: {
    width: 4,
    height: 40,
    borderRadius: 2,
    marginRight: 12,
  },
  eventInfo: {
    flex: 1,
  },
  eventTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 6,
  },
  eventMeta: {
    flexDirection: 'row',
    gap: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: '#666666',
  },
  eventTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  tag: {
    backgroundColor: '#F0F0F0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  tagText: {
    fontSize: 12,
    color: '#666666',
  },
  eventActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    alignItems: 'center',
  },
  actionButtonText: {
    fontSize: 14,
    color: '#000000',
    fontWeight: '500',
  },
});