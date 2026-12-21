import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { HelperText, Text, TextInput } from 'react-native-paper';

import {
  Appbar,
  Button,
  Dialog,
  List,
  RadioButton,
  SafeAreaView,
  Slider,
  SwitchItem,
} from '@components';
import {
  useTheme,
  useTranslationSettings,
  type TranslationDisplay,
  type TranslationProvider,
} from '@hooks/persisted';
import { getString } from '@i18n/translations';
import { TranslateSettingsScreenProps } from '@navigators/types';
import { clearCache, getCacheSize } from '@services/translate';
import { LANGUAGES } from '@services/translate/languages';
import {
  fetchAiModels,
  isAiConfigured,
  testAiConnection,
} from '@services/translate/providers';
import { showToast } from '@utils/showToast';

type Choice = { value: string; label: string };
type DialogName = 'provider' | 'source' | 'target' | 'display' | 'model';

type ChoiceDialogProps = {
  title: string;
  visible: boolean;
  choices: Choice[];
  value: string;
  onSelect: (value: string) => void;
  onDismiss: () => void;
};

const ChoiceDialog = ({
  title,
  visible,
  choices,
  value,
  onSelect,
  onDismiss,
}: ChoiceDialogProps) => {
  const theme = useTheme();
  return (
    <Dialog.Root visible={visible} onDismiss={onDismiss}>
      <Dialog.Title>{title}</Dialog.Title>
      <Dialog.ScrollArea>
        <FlatList
          data={choices}
          keyExtractor={choice => choice.value}
          renderItem={({ item }) => (
            <RadioButton
              label={item.label}
              status={value === item.value}
              onPress={() => {
                onSelect(item.value);
                onDismiss();
              }}
              theme={theme}
            />
          )}
          style={styles.list}
        />
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Dialog.Action onPress={onDismiss}>
          {getString('common.cancel')}
        </Dialog.Action>
      </Dialog.Actions>
    </Dialog.Root>
  );
};

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const TranslateSettings = ({ navigation }: TranslateSettingsScreenProps) => {
  const theme = useTheme();
  const settings = useTranslationSettings();
  const { setTranslationSettings: set } = settings;
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [dragTemperature, setDragTemperature] = useState<number>();
  const [aiResult, setAiResult] = useState<{ ok: boolean; text: string }>();
  const [busy, setBusy] = useState(false);
  const [cacheSize, setCacheSize] = useState(getCacheSize);

  const providers: Choice[] = [
    { value: 'google', label: getString('translate.providerGoogle') },
    { value: 'microsoft', label: getString('translate.providerMicrosoft') },
    { value: 'ai', label: getString('translate.providerAi') },
  ];
  const displays: Choice[] = [
    { value: 'replace', label: getString('translate.displayReplace') },
    { value: 'dual', label: getString('translate.displayDual') },
  ];
  const targets: Choice[] = LANGUAGES.map(({ code, name }) => ({
    value: code,
    label: name,
  }));
  const sources: Choice[] = [
    { value: 'auto', label: getString('translate.autoDetect') },
    ...targets,
  ];
  const labelOf = (choices: Choice[], value: string) =>
    choices.find(choice => choice.value === value)?.label ?? value;

  const runAiAction = async (action: () => Promise<void>) => {
    if (!isAiConfigured(settings)) {
      setAiResult({ ok: false, text: getString('translate.aiNotConfigured') });
      return;
    }
    setBusy(true);
    setAiResult(undefined);
    try {
      await action();
    } catch (error) {
      setAiResult({
        ok: false,
        text: getString('translate.failed', { message: errorMessage(error) }),
      });
    } finally {
      setBusy(false);
    }
  };

  const chooseModel = () =>
    runAiAction(async () => {
      const list = await fetchAiModels(settings);
      if (list.length === 0) {
        setAiResult({ ok: false, text: getString('translate.noModels') });
        return;
      }
      setModels(list);
      setDialog('model');
    });

  const testConnection = () =>
    runAiAction(async () => {
      const sample = await testAiConnection(settings);
      setAiResult({
        ok: true,
        text: getString('translate.testSuccess', { sample }),
      });
    });

  const inputProps = {
    mode: 'outlined' as const,
    autoCapitalize: 'none' as const,
    autoCorrect: false,
    style: styles.input,
    textColor: theme.onSurface,
    theme: { colors: { ...theme } },
  };

  return (
    <SafeAreaView excludeTop>
      <Appbar
        mode="small"
        title={getString('translate.settings')}
        handleGoBack={() => navigation.goBack()}
        theme={theme}
      />
      <ScrollView keyboardShouldPersistTaps="handled">
        <List.Section>
          <List.SubHeader theme={theme}>
            {getString('translate.provider')}
          </List.SubHeader>
          <List.Item
            title={getString('translate.provider')}
            description={labelOf(providers, settings.provider)}
            onPress={() => setDialog('provider')}
            theme={theme}
          />
        </List.Section>
        <List.Section>
          <List.SubHeader theme={theme}>
            {getString('translate.language')}
          </List.SubHeader>
          <List.Item
            title={getString('translate.sourceLanguage')}
            description={labelOf(sources, settings.sourceLang)}
            onPress={() => setDialog('source')}
            theme={theme}
          />
          <List.Item
            title={getString('translate.targetLanguage')}
            description={labelOf(targets, settings.targetLang)}
            onPress={() => setDialog('target')}
            theme={theme}
          />
        </List.Section>
        <List.Section>
          <List.SubHeader theme={theme}>
            {getString('translate.display')}
          </List.SubHeader>
          <List.Item
            title={getString('translate.display')}
            description={labelOf(displays, settings.display)}
            onPress={() => setDialog('display')}
            theme={theme}
          />
          <SwitchItem
            label={getString('translate.autoTranslate')}
            description={getString('translate.autoTranslateDesc')}
            value={settings.autoTranslate}
            onPress={() => set({ autoTranslate: !settings.autoTranslate })}
            theme={theme}
          />
        </List.Section>
        {settings.provider === 'ai' ? (
          <List.Section>
            <List.SubHeader theme={theme}>
              {getString('translate.ai')}
            </List.SubHeader>
            <TextInput
              {...inputProps}
              label={getString('translate.baseUrl')}
              value={settings.aiBaseUrl}
              keyboardType="url"
              onChangeText={aiBaseUrl => set({ aiBaseUrl })}
            />
            <TextInput
              {...inputProps}
              label={getString('translate.apiKey')}
              value={settings.aiApiKey}
              secureTextEntry
              onChangeText={aiApiKey => set({ aiApiKey })}
            />
            <TextInput
              {...inputProps}
              label={getString('translate.model')}
              value={settings.aiModel}
              onChangeText={aiModel => set({ aiModel })}
              right={
                <TextInput.Icon
                  icon="format-list-bulleted"
                  accessibilityLabel={getString('translate.chooseModel')}
                  disabled={busy}
                  onPress={chooseModel}
                />
              }
            />
            <TextInput
              {...inputProps}
              label={getString('translate.prompt')}
              value={settings.aiPrompt}
              multiline
              onChangeText={aiPrompt => set({ aiPrompt })}
            />
            <HelperText type="info" style={styles.helper}>
              {getString('translate.promptHelp')}
            </HelperText>
            <Text style={[styles.label, { color: theme.onSurface }]}>
              {getString('translate.temperature', {
                value: (dragTemperature ?? settings.aiTemperature).toFixed(1),
              })}
            </Text>
            <Slider
              value={settings.aiTemperature}
              min={0}
              max={2}
              step={0.1}
              accessibilityLabel={getString('translate.temperature', {
                value: settings.aiTemperature.toFixed(1),
              })}
              onValueChange={setDragTemperature}
              onSlidingComplete={aiTemperature => {
                setDragTemperature(undefined);
                set({ aiTemperature });
              }}
            />
            <View style={styles.row}>
              <Button
                mode="outlined"
                loading={busy}
                disabled={busy}
                onPress={testConnection}
              >
                {getString(
                  busy ? 'translate.testing' : 'translate.testConnection',
                )}
              </Button>
            </View>
            {aiResult ? (
              <Text
                selectable
                style={[
                  styles.label,
                  { color: aiResult.ok ? theme.primary : theme.error },
                ]}
              >
                {aiResult.text}
              </Text>
            ) : null}
          </List.Section>
        ) : null}
        <List.Section>
          <List.SubHeader theme={theme}>
            {getString('translate.cache')}
          </List.SubHeader>
          <List.Item
            title={getString('translate.clearCache')}
            description={getString('translate.cacheCount', {
              count: cacheSize,
            })}
            onPress={() => {
              clearCache();
              setCacheSize(0);
              showToast(getString('translate.cacheCleared'));
            }}
            theme={theme}
          />
        </List.Section>
      </ScrollView>
      <ChoiceDialog
        title={getString('translate.provider')}
        visible={dialog === 'provider'}
        choices={providers}
        value={settings.provider}
        onSelect={value => {
          setAiResult(undefined);
          set({ provider: value as TranslationProvider });
        }}
        onDismiss={() => setDialog(null)}
      />
      <ChoiceDialog
        title={getString('translate.sourceLanguage')}
        visible={dialog === 'source'}
        choices={sources}
        value={settings.sourceLang}
        onSelect={sourceLang => set({ sourceLang })}
        onDismiss={() => setDialog(null)}
      />
      <ChoiceDialog
        title={getString('translate.targetLanguage')}
        visible={dialog === 'target'}
        choices={targets}
        value={settings.targetLang}
        onSelect={targetLang => set({ targetLang })}
        onDismiss={() => setDialog(null)}
      />
      <ChoiceDialog
        title={getString('translate.display')}
        visible={dialog === 'display'}
        choices={displays}
        value={settings.display}
        onSelect={value => set({ display: value as TranslationDisplay })}
        onDismiss={() => setDialog(null)}
      />
      <ChoiceDialog
        title={getString('translate.model')}
        visible={dialog === 'model'}
        choices={models.map(model => ({ value: model, label: model }))}
        value={settings.aiModel}
        onSelect={aiModel => set({ aiModel })}
        onDismiss={() => setDialog(null)}
      />
    </SafeAreaView>
  );
};

export default TranslateSettings;

const styles = StyleSheet.create({
  helper: { marginHorizontal: 8 },
  input: { marginBottom: 8, marginHorizontal: 16 },
  label: { fontSize: 14, marginHorizontal: 16, marginVertical: 8 },
  list: { maxHeight: 480 },
  row: { alignItems: 'flex-start', marginHorizontal: 16, marginVertical: 8 },
});
