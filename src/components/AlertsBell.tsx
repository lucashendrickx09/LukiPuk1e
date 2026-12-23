import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useNotifications } from '@/store/notifications';
import { colors } from '@/theme';

// Header bell with an unread badge. Used as headerRight on the tab screens.
export function AlertsBell({ inset = 0 }: { inset?: number }) {
  const count = useNotifications((s) => s.items.filter((i) => !i.read).length);
  return (
    <TouchableOpacity
      onPress={() => router.push('/alerts')}
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `Alerts, ${count} unread` : 'Alerts'}
      activeOpacity={0.7}
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        marginRight: inset,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.hairline,
        borderTopColor: colors.highlight,
      }}>
      <Ionicons name="notifications-outline" size={20} color={colors.text} />
      {count > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: -3,
            right: -3,
            borderWidth: 2,
            borderColor: colors.bg,
            backgroundColor: colors.red,
            borderRadius: 10,
            minWidth: 20,
            height: 20,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 3,
          }}>
          <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>
            {count > 9 ? '9+' : count}
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}
