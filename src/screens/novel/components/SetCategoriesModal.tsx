import React, { useEffect, useState } from 'react';
import { Dimensions, FlatList, StyleSheet, Text, View } from 'react-native';
import { NavigationProp, useNavigation } from '@react-navigation/native';

import { Button, Dialog } from '@components/index';

import { useTheme } from '@hooks/persisted';

import { useBoolean } from '@hooks';
import { getString } from '@i18n/translations';
import AddCategoryModal from '@screens/Categories/components/AddCategoryModal';
import { BUILT_IN_CATEGORY_IDS } from '@database/constants';
import { getCategoriesWithCount } from '@database/queries/CategoryQueries';
import { updateNovelCategories } from '@database/queries/NovelQueries';
import { CCategory, Category } from '@database/types';
import { Checkbox } from '@components/Checkbox/Checkbox';
import xor from 'lodash-es/xor';
import { RootStackParamList } from '@navigators/types';

interface SetCategoryModalProps {
  novelIds: number[];
  initialCategoryIds?: number[];
  visible: boolean;
  onEditCategories?: () => void;
  closeModal: () => void;
  onSuccess?: () => void | Promise<void>;
  onSubmit?: (categoryIds: number[]) => void | Promise<void>;
}

const SetCategoryModal: React.FC<SetCategoryModalProps> = ({
  novelIds,
  initialCategoryIds,
  closeModal,
  visible,
  onSuccess,
  onEditCategories,
  onSubmit,
}) => {
  const theme = useTheme();
  const { navigate } = useNavigation<NavigationProp<RootStackParamList>>();
  const [selectedCategories, setSelectedCategories] = useState<Category[]>([]);
  const [categories = [], setCategories] = useState<CCategory[]>();

  const {
    value: addingCategory,
    setTrue: showAddCategory,
    setFalse: closeAddCategory,
  } = useBoolean();

  // Callers may pass a new array on every render; only reload when the ids
  // change, so a re-render can't reset what the user has checked.
  const novelIdsKey = novelIds.join(',');

  useEffect(() => {
    let active = true;
    const ids = novelIdsKey ? novelIdsKey.split(',').map(Number) : [];
    void getCategoriesWithCount(ids).then(result => {
      if (active) {
        setCategories(result);
        setSelectedCategories(
          result.filter(category =>
            initialCategoryIds
              ? initialCategoryIds.includes(category.id)
              : category.novelsCount,
          ),
        );
      }
    });
    return () => {
      active = false;
    };
  }, [initialCategoryIds, novelIdsKey]);

  // A library created from here gets checked, and Default unchecked, so the
  // novel is kept separately.
  const handleCategoryCreated = async (created?: Category) => {
    if (!created) return;

    const result = await getCategoriesWithCount(novelIds);
    setCategories(result);
    setSelectedCategories(current => {
      const keptIds = new Set(current.map(category => category.id));
      keptIds.delete(BUILT_IN_CATEGORY_IDS.default);
      keptIds.add(created.id);
      return result.filter(category => keptIds.has(category.id));
    });
  };

  return (
    <>
      <Dialog.Root visible={visible && !addingCategory} onDismiss={closeModal}>
        <Dialog.Title>{getString('categories.setCategories')}</Dialog.Title>
        <Dialog.ScrollArea>
          <FlatList
            data={categories}
            style={styles.categoryList}
            renderItem={({ item }) => (
              <Checkbox
                status={
                  selectedCategories.find(
                    category => category.id === item.id,
                  ) !== undefined
                }
                label={item.name}
                onPress={() =>
                  setSelectedCategories(xor(selectedCategories, [item]))
                }
                theme={theme}
              />
            )}
            ListEmptyComponent={
              <Text
                style={[
                  styles.emptyMessage,
                  { color: theme.onSurfaceVariant },
                ]}
              >
                {getString('categories.setModalEmptyMsg')}
              </Text>
            }
          />
          <Button
            icon="plus"
            title={getString('categories.newLibrary')}
            onPress={showAddCategory}
            style={styles.addButton}
          />
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Dialog.Action
            onPress={() => {
              navigate('MoreStack', {
                screen: 'Categories',
              });
              closeModal();
              onEditCategories?.();
            }}
          >
            {getString('common.edit')}
          </Dialog.Action>
          <View style={styles.flex} />
          <Dialog.Action onPress={closeModal}>
            {getString('common.cancel')}
          </Dialog.Action>
          <Dialog.Action
            onPress={async () => {
              const categoryIds = selectedCategories.map(
                category => category.id,
              );
              if (onSubmit) {
                await onSubmit(categoryIds);
              } else {
                await updateNovelCategories(novelIds, categoryIds);
              }
              closeModal();
              void onSuccess?.();
            }}
          >
            {getString('common.ok')}
          </Dialog.Action>
        </Dialog.Actions>
      </Dialog.Root>
      <AddCategoryModal
        visible={visible && addingCategory}
        closeModal={closeAddCategory}
        onSuccess={handleCategoryCreated}
      />
    </>
  );
};

export default SetCategoryModal;

const styles = StyleSheet.create({
  addButton: {
    alignSelf: 'flex-start',
    marginHorizontal: 12,
    marginVertical: 4,
  },
  categoryList: {
    maxHeight: Dimensions.get('window').height * 0.4,
  },
  emptyMessage: {
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  flex: {
    flex: 1,
  },
});
