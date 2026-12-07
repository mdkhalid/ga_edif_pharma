import { createCatalogApi } from '@medichain/api-client';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card, Screen } from '../../components/ui/Screen';
import { ProductRow } from '../../components/ProductRow';
import { callAuthedClient } from '../../lib/api/client';
import { apiErrorMessage } from '../../lib/api/message';
import type { CatalogStackParamList } from '../../navigation/types';
import { colors, spacing, typography } from '../../theme';

const PAGE_SIZE = 20;

/**
 * Catalogue browse (P12).
 *
 * Search is a substring match on the product name here — salt-combination
 * discovery is its own screen, because the server's salt engine uses a different
 * endpoint and a different result shape. Paging is explicit rather than
 * infinite: a "next page" button is easier to recover from on a flaky mobile
 * connection than an auto-fetching list.
 */
export function CatalogScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CatalogStackParamList, 'Catalog'>>();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const products = useQuery({
    queryKey: ['catalog', 'list', search, page],
    queryFn: () =>
      callAuthedClient((client) =>
        createCatalogApi(client).list({
          page,
          pageSize: PAGE_SIZE,
          ...(search === '' ? {} : { search }),
        }),
      ),
  });

  return (
    <Screen title="Catalogue" subtitle="Browse products or search by salt combination">
      <View style={styles.searchContainer}>
        <Input
          label="Product name"
          value={draft}
          onChangeText={setDraft}
          placeholder="e.g. Dolo"
          onSubmitEditing={() => {
            setPage(1);
            setSearch(draft.trim());
          }}
        />
        <Button
          title="Search products"
          variant="secondary"
          onPress={() => {
            setPage(1);
            setSearch(draft.trim());
          }}
        />
        <Button
          title="Search by salt combination"
          variant="secondary"
          onPress={() => navigation.navigate('SaltSearch')}
        />
      </View>

      {products.isPending ? (
        <ActivityIndicator color={colors.brand700} />
      ) : products.isError || products.data === undefined ? (
        <Card>
          <Text style={styles.body}>{apiErrorMessage(products.error)}</Text>
        </Card>
      ) : products.data.data.length === 0 ? (
        <Card>
          <Text style={typography.body}>No products found</Text>
          <Text style={typography.muted}>Try a shorter name or a salt search.</Text>
        </Card>
      ) : (
        <FlatList
          data={products.data.data}
          keyExtractor={(product) => product.id}
          scrollEnabled={false}
          renderItem={({ item }) => (
            <Card style={styles.productCard} onPress={() => navigation.navigate('ProductDetail', { productId: item.id })}>
              <View style={styles.productInfo}>
                <Text style={styles.productName}>{item.name}</Text>
                <Text style={styles.productMeta}>
                  {item.strength} · {item.pack_size} {item.pack_unit}
                </Text>
              </View>
              <Text style={styles.productPrice}>₹{item.price}</Text>
            </Card>
          )}
        />
        {products.data.meta.hasNext ? (
          <Button title="Next page" variant="secondary" onPress={() => setPage(page + 1)} style={styles.loadMoreButton} />
        ) : null}
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchContainer: {
    padding: spacing.lg,
    backgroundColor: colors.brand50,
    borderRadius: radius.card,
    marginBottom: spacing.lg,
    shadowColor: colors.brand900,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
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
  productInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  productName: { ...typography.body, color: colors.brand900 },
  productMeta: { ...typography.muted, fontSize: 12 },
  productPrice: { ...typography.subtitle, fontWeight: '600', color: colors.brand700 },

  loadMoreButton: {
    marginTop: spacing.lg,
    alignSelf: 'stretch',
    borderRadius: radius.control,
  },
});