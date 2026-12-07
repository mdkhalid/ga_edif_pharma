import { ApiError, createCartApi, createOrdersApi } from '@medichain/api-client';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card, Screen } from '../../components/ui/Screen';
import { callAuthedClient, idempotencyKey } from '../../lib/api/client';
import { apiErrorMessage } from '../../lib/api/message';
import type { AppTabParamList } from '../../navigation/types';
import { colors, spacing, typography } from '../../theme';

/**
 * Cart review and checkout (P12).
 *
 * The cart is read from the server, not from local state: unit price and stock
 * are recomputed on every change, so a price change between adding an item and
 * paying is reflected rather than silently honoured. Checkout deliberately
 * shows server errors verbatim - prescription, credit and stock gates all live
 * there, and a generic "order failed" would leave the buyer guessing.
 */
export function CartScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<AppTabParamList, 'Cart'>>();
  const queryClient = useQueryClient();
  const [address, setAddress] = useState('');

  const cart = useQuery({
    queryKey: ['cart'],
    queryFn: () => callAuthedClient((client) => createCartApi(client).get()),
  });

  const update = useMutation({
    mutationFn: ({ productId, quantity }: { productId: string; quantity: number }) =>
      callAuthedClient((client) => createCartApi(client).updateQuantity(productId, quantity)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
  });

  const remove = useMutation({
    mutationFn: (productId: string) =>
      callAuthedClient((client) => createCartApi(client).remove(productId)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
  });

  const place = useMutation({
    mutationFn: (deliveryAddress: string) =>
      callAuthedClient((client) =>
        createOrdersApi(client).place({ deliveryAddress }, idempotencyKey()),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });

  const lines = cart.data?.items ?? [];
  const canCheckout = address.trim() !== '' && lines.length > 0 && !place.isPending;

  return (
    <Screen title="Cart" subtitle="Prices and stock are checked again at checkout">
      {cart.isPending ? (
        <ActivityIndicator color={colors.brand700} />
      ) : cart.isError || cart.data === undefined ? (
        <Card>
          <Text style={styles.body}>
            {cart.error instanceof ApiError && cart.error.code === 'NOT_FOUND'
              ? 'Your cart is empty. Add a product from the catalogue to get started.'
              : apiErrorMessage(cart.error)}
          </Text>
          <Button title="Browse catalogue" variant="secondary" onPress={() => navigation.navigate('Catalog')} />
        </Card>
      ) : (
        <>
          {lines.length === 0 ? (
            <Card>
              <Text style={styles.body}>Your cart is empty.</Text>
              <Button title="Browse catalogue" variant="secondary" onPress={() => navigation.navigate('Catalog')} />
            </Card>
          ) : (
            <FlatList
              data={lines}
              keyExtractor={(line) => line.productId}
              scrollEnabled={false}
              renderItem={({ item }) => {
                const quantity = Number(item.quantity);
                return (
                  <Card style={styles.productCard} onPress={() => navigation.navigate('ProductDetail', { productId: item.productId })}>
                    <View style={styles.productRow}>
                      <Text style={styles.productName}>{item.productName}</Text>
                      <Text style={styles.productQty}>Qty: {item.quantity}</Text>
                      <Text style={styles.productPrice}>₹{item.unitPrice}</Text>
                    </View>
                    <View style={styles.productActions}>
                      <Button title="−" variant="secondary" size="small" disabled={update.isPending || !Number.isFinite(quantity) || quantity <= 1} onPress={() => update.mutate({ productId: item.productId, quantity: quantity - 1 }) } />
                      <Text style={styles.productQtyNumber}>{quantity}</Text>
                      <Button title="+" variant="secondary" size="small" loading={update.isPending} disabled={!Number.isFinite(quantity)} onPress={() => update.mutate({ productId: item.productId, quantity: quantity + 1 }) } />
                      <Button title="×" variant="secondary" size="small" loading={remove.isPending} onPress={() => remove.mutate(item.productId)} />
                    </View>
                  </Card>
                );
              }}
            />
          )}

          <Card style={styles.totalsCard}>
            <View style={styles.totalsRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalAmount}>₹{cart.data.total}</Text>
            </View>
          </Card>

          {address ? (
            <Card style={styles.addressCard}>
              <Text style={styles.addressLabel}>Delivery address</Text>
              <Input
                label="Delivery address"
                value={address}
                onChangeText={setAddress}
                placeholder="Flat, street, city, PIN"
                multiline
                rows={3}
              />
            </Card>
          ) : null}

          <Card style={styles.actionCard}>
            <Button
              title={`Place order · ₹${cart.data.total}`}
              loading={place.isPending}
              disabled={!canCheckout}
              onPress={() => place.mutate(address.trim())}
            />
            {place.isError ? (
              <Text style={styles.errorMsg}>{apiErrorMessage(place.error)}</Text>
            ) : null}
            {place.isSuccess ? (
              <>
                <Text style={styles.successMsg}>Order {place.data.id.slice(0, 8)} placed.</Text>
                <Button title="View orders" variant="secondary" onPress={() => navigation.navigate('Orders')} />
              </>
            ) : null}
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.onBackground },
  muted: { ...typography.muted },

  productCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
    shadowColor: colors.brand900,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  productRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  productName: { ...typography.body, color: colors.brand900, flex: 1 },
  productQty: { ...typography.muted, fontSize: 12, marginRight: spacing.sm },
  productQtyNumber: { ...typography.body, fontWeight: '600', color: colors.brand700, marginLeft: spacing.xs },
  productPrice: { ...typography.subtitle, fontWeight: '600', color: colors.brand700 },

  totalsCard: {
    backgroundColor: colors.brand50,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginTop: spacing.lg,
    shadowColor: colors.brand900,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  totalsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: { ...typography.subtitle, color: colors.brand900 },
  totalAmount: { ...typography.subtitle, fontWeight: '700', color: colors.brand700 },

  addressCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginTop: spacing.lg,
    shadowColor: colors.brand900,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  addressLabel: { ...typography.subtitle, color: colors.brand900, marginBottom: spacing.xs },

  actionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginTop: spacing.lg,
    shadowColor: colors.brand900,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },

  errorMsg: { ...typography.muted, color: colors.danger, marginBottom: spacing.sm },
  successMsg: { ...typography.subtitle, color: colors.success, marginBottom: spacing.sm },
});