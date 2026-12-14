import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { Dialog } from '@components/index';
import { RadioButton } from '@components/RadioButton/RadioButton';
import { useTheme } from '@hooks/persisted';
import { getString } from '@i18n/translations';
import {
  DownloadChoice,
  registerDownloadPrompt,
} from '@services/translation/downloadChoice';
import {
  getTranslationSettings,
  TRANSLATION_LANGUAGES,
} from '@services/translation/settings';

type Resolve = (choice: DownloadChoice | null) => void;

const DownloadModeDialog = () => {
  const theme = useTheme();
  const [pending, setPending] = useState<{ resolve: Resolve }>();
  const [language, setLanguage] = useState('id');

  useEffect(
    () =>
      registerDownloadPrompt(resolve => {
        setLanguage(getTranslationSettings().targetLanguage);
        setPending({ resolve });
      }),
    [],
  );

  if (!pending) return null;

  const finish = (choice: DownloadChoice | null) => {
    setPending(undefined);
    pending.resolve(choice);
  };

  return (
    <Dialog.Root visible onDismiss={() => finish(null)}>
      <Dialog.Title>Unduh bab</Dialog.Title>
      <Dialog.ScrollArea>
        <Text style={[styles.hint, { color: theme.onSurfaceVariant }]}>
          Bahasa terjemahan
        </Text>
        <FlatList
          style={styles.list}
          data={TRANSLATION_LANGUAGES}
          keyExtractor={item => item.code}
          renderItem={({ item }) => (
            <RadioButton
              status={item.code === language}
              label={item.name}
              onPress={() => setLanguage(item.code)}
              theme={theme}
            />
          )}
        />
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Dialog.Action onPress={() => finish(null)}>
          {getString('common.cancel')}
        </Dialog.Action>
        <View style={styles.flex} />
        <Dialog.Action onPress={() => finish({})}>Unduh saja</Dialog.Action>
        <Dialog.Action onPress={() => finish({ translateTo: language })}>
          Terjemahkan
        </Dialog.Action>
      </Dialog.Actions>
    </Dialog.Root>
  );
};

export default DownloadModeDialog;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hint: { paddingHorizontal: 24, paddingTop: 8 },
  list: { maxHeight: 280 },
});
