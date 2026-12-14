import React, { useState } from 'react';
import { FlatList, ScrollView, StyleSheet } from 'react-native';
import { TextInput } from 'react-native-paper';
import { useMMKVObject, useMMKVString } from 'react-native-mmkv';

import { Appbar, Dialog, List, RadioButton, SafeAreaView } from '@components';
import { useTheme } from '@hooks/persisted';
import { useNavigation } from '@react-navigation/native';
import { getString } from '@i18n/translations';
import {
  DEFAULT_TRANSLATION_SETTINGS,
  DownloadMode,
  TRANSLATION_GEMINI_API_KEY,
  TRANSLATION_LANGUAGES,
  TRANSLATION_PROVIDERS,
  TRANSLATION_SETTINGS,
  TranslationSettings,
} from '@services/translation/settings';

const DOWNLOAD_MODES: { id: DownloadMode; label: string }[] = [
  { id: 'ask', label: 'Selalu tanya' },
  { id: 'plain', label: 'Unduh saja' },
  { id: 'translate', label: 'Terjemahkan lalu simpan' },
];

type Picker = 'provider' | 'targetLanguage' | 'downloadMode';

const SettingsTranslationScreen = () => {
  const theme = useTheme();
  const { goBack } = useNavigation();
  const [stored, setStored] =
    useMMKVObject<Partial<TranslationSettings>>(TRANSLATION_SETTINGS);
  const settings = { ...DEFAULT_TRANSLATION_SETTINGS, ...stored };
  const [apiKey = '', setApiKey] = useMMKVString(TRANSLATION_GEMINI_API_KEY);
  const [picker, setPicker] = useState<Picker>();
  const [editingKey, setEditingKey] = useState(false);
  const [draftKey, setDraftKey] = useState('');

  const pickers = {
    provider: { title: 'Mesin terjemah', options: TRANSLATION_PROVIDERS },
    targetLanguage: {
      title: 'Bahasa tujuan',
      options: TRANSLATION_LANGUAGES.map(item => ({
        id: item.code,
        label: item.name,
      })),
    },
    downloadMode: { title: 'Saat mengunduh bab', options: DOWNLOAD_MODES },
  };
  const selectedLabel = (key: Picker) =>
    pickers[key].options.find(option => option.id === settings[key])?.label;
  const current = picker && pickers[picker];

  return (
    <SafeAreaView excludeTop>
      <Appbar
        mode="small"
        title="Terjemahan"
        handleGoBack={goBack}
        theme={theme}
      />
      <ScrollView style={[{ backgroundColor: theme.background }, styles.flex]}>
        {(Object.keys(pickers) as Picker[]).map(key => (
          <List.Item
            key={key}
            title={pickers[key].title}
            description={selectedLabel(key)}
            onPress={() => setPicker(key)}
            theme={theme}
          />
        ))}
        <List.Item
          title="API key Gemini"
          description={
            apiKey
              ? 'Sudah diisi'
              : 'Belum diisi. Buat gratis di aistudio.google.com/apikey'
          }
          onPress={() => {
            setDraftKey(apiKey);
            setEditingKey(true);
          }}
          theme={theme}
        />
      </ScrollView>

      <Dialog.Root visible={!!current} onDismiss={() => setPicker(undefined)}>
        <Dialog.Title>{current?.title ?? ''}</Dialog.Title>
        <Dialog.ScrollArea>
          <FlatList
            style={styles.list}
            data={current?.options as { id: string; label: string }[]}
            keyExtractor={option => option.id}
            renderItem={({ item }) => (
              <RadioButton
                status={!!picker && settings[picker] === item.id}
                label={item.label}
                onPress={() => {
                  setStored({ ...settings, [picker!]: item.id });
                  setPicker(undefined);
                }}
                theme={theme}
              />
            )}
          />
        </Dialog.ScrollArea>
      </Dialog.Root>

      <Dialog.Root visible={editingKey} onDismiss={() => setEditingKey(false)}>
        <Dialog.Title>API key Gemini</Dialog.Title>
        <Dialog.Content>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            mode="outlined"
            defaultValue={draftKey}
            onChangeText={setDraftKey}
            theme={{ colors: { ...theme } }}
          />
        </Dialog.Content>
        <Dialog.Actions>
          <Dialog.Action onPress={() => setEditingKey(false)}>
            {getString('common.cancel')}
          </Dialog.Action>
          <Dialog.Action
            onPress={() => {
              setApiKey(draftKey.trim());
              setEditingKey(false);
            }}
          >
            {getString('common.ok')}
          </Dialog.Action>
        </Dialog.Actions>
      </Dialog.Root>
    </SafeAreaView>
  );
};

export default SettingsTranslationScreen;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { maxHeight: 400 },
});
