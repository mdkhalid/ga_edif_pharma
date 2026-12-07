import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/ui/Button';
import { Card, Screen } from '../../components/ui/Screen';
import { callAuthed } from '../../lib/api/client';
import type { AppTabParamList } from '../../navigation/types';
import { colors, spacing, typography } from '../../theme';

/**
 * Home / storefront entry.
 *
 * Fetches the profile through `callAuthed`, which refreshes and retries once on a
 * 401, so a session whose access token expired while the app was backgrounded
 * recovers silently rather than showing an error the user cannot act on.
 */
export function HomeScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<AppTabParamList, 'Home'>>();
  const profile = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => callAuthed((auth) => auth.me()),
  });

  if (profile.isPending) {
    return (
      <Screen title="Home">
        <ActivityIndicator color={colors.brand700} />
      </Screen>
    );
  }

  if (profile.isError || profile.data === undefined) {
    return (
      <Screen title="Home">
        <Card>
          <Text style={styles.body}>We could not load your profile.</Text>
          <Text style={styles.muted}>
            This usually means the session has ended. Signing in again should fix it.
          </Text>
        </Card>
      </Screen>
    );
  }

  const user = profile.data;

  return (
    <Screen title={`Hello, ${user.fullName}`} subtitle={user.email ?? user.phone ?? undefined}>
      <View style={styles.profileHeader}>
        <Text style={styles.profileName}>Hello, {user.fullName}</Text>
        <Text style={styles.profileEmail}>{user.email ?? user.phone ?? ''}</Text>
      </View>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Your account</Text>
        <Text style={styles.cardSub}>{Status: {user.status}}</Text>
        <Text style={styles.cardSub}>Roles: {user.roles.join(', ') || '—'}</Text>
      </Card>

      <Card style={styles.card} onPress={() => navigation.navigate('Catalog')}>
        <View style={styles.cardContent}>
          <Text style={styles.cardTitle}>Order medicines</Text>
          <Text style={styles.cardSub}>
            Browse the catalogue, search by salt composition, add items to cart, and place an order.
          </Text>
        </View>
      </Card>

      <Card style={styles.card} onPress={() => navigation.navigate('Cart')}>
        <View style={styles.cardContent}>
          <Text style={styles.cardTitle}>Cart</Text>
          <Text style={styles.cardSub}>View your selected items</Text>
        </View>
      </Card>

      <Card style={styles.card} onPress={() => navigation.navigate('Orders')}>
        <View style={styles.cardContent}>
          <Text style={styles.cardTitle}>My orders</Text>
          <Text style={styles.cardSub}>Past orders and history</Text>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileHeader: {
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.brand50,
    borderRadius: radius.card,
    marginBottom: spacing.lg,
  },
  profileName: { ...typography.title, color: colors.brand900, marginBottom: spacing.xs },
  profileEmail: { ...typography.muted },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    shadowColor: colors.brand900,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTitle: { ...typography.subtitle, color: colors.brand900, marginBottom: spacing.xs },
  cardSub: { ...typography.muted, fontSize: 12 },

  // List-like content inside cards
  cardContent: {},
});