import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { HelperText, TextInput } from 'react-native-paper';

import { Dialog, IconButtonV2, Slider } from '@components';
import Switch from '@components/Switch/Switch';
import {
  TTS_CHARACTER_FRAME_SIZE_MIN,
  useTheme,
  useTtsCharacterSettings,
  type TtsCharacter,
} from '@hooks/persisted';
import { getString } from '@i18n/translations';
import { showToast } from '@utils/showToast';

import TtsCharacterPhoto from '../TtsCharacterPhoto';
import {
  parseTtsCharacterAliases,
  validateTtsCharacterDraft,
} from '../../utils/ttsCharacterMatcher';
import {
  deleteTtsCharacterPhoto,
  pickTtsCharacterPhoto,
} from '../../utils/ttsCharacterPhotos';

interface Draft {
  id: string;
  isNew: boolean;
  name: string;
  aliases: string;
  photoPath?: string;
  originalPhotoPath?: string;
}

type Mode = 'list' | 'form' | 'delete';

const FRAME_SIZE_STEP = 4;

const createCharacterId = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** A photo chosen in the form but not saved yet is only a stray copy. */
const discardUnsavedPhoto = (draft: Draft | null) => {
  if (draft && draft.photoPath !== draft.originalPhotoPath) {
    void deleteTtsCharacterPhoto(draft.photoPath);
  }
};

interface TtsCharactersModalProps {
  visible: boolean;
  onDismiss: () => void;
}

const TtsCharactersModal = ({
  visible,
  onDismiss,
}: TtsCharactersModalProps) => {
  const theme = useTheme();
  const { characters, frameSize, setTtsCharacterSettings } =
    useTtsCharacterSettings();
  const [dragSize, setDragSize] = useState<number>();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // The longest screen side is enough for the frame to cover the whole screen.
  const maxFrameSize =
    TTS_CHARACTER_FRAME_SIZE_MIN +
    Math.ceil(
      (Math.max(windowWidth, windowHeight) - TTS_CHARACTER_FRAME_SIZE_MIN) /
        FRAME_SIZE_STEP,
    ) *
      FRAME_SIZE_STEP;
  const [mode, setMode] = useState<Mode>('list');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string>();
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const strings = {
    title: getString('readerScreen.bottomSheet.ttsCharacters'),
    add: getString('readerScreen.bottomSheet.ttsCharacterAdd'),
    edit: getString('readerScreen.bottomSheet.ttsCharacterEdit'),
    name: getString('readerScreen.bottomSheet.ttsCharacterName'),
    aliases: getString('readerScreen.bottomSheet.ttsCharacterAliases'),
    aliasesHint: getString('readerScreen.bottomSheet.ttsCharacterAliasesHint'),
    choosePhoto: getString('readerScreen.bottomSheet.ttsCharacterChoosePhoto'),
    changePhoto: getString('readerScreen.bottomSheet.ttsCharacterChangePhoto'),
    empty: getString('readerScreen.bottomSheet.ttsCharactersEmpty'),
    photoSize: getString('readerScreen.bottomSheet.ttsCharacterPhotoSize'),
  };

  const backToList = () => {
    setDraft(null);
    setDeleteId(null);
    setError(undefined);
    setMode('list');
  };

  const dismiss = () => {
    discardUnsavedPhoto(draft);
    backToList();
    onDismiss();
  };

  const closeForm = () => {
    discardUnsavedPhoto(draft);
    backToList();
  };

  const openForm = (character?: TtsCharacter) => {
    setError(undefined);
    setDraft({
      id: character?.id ?? createCharacterId(),
      isNew: !character,
      name: character?.name ?? '',
      aliases: character?.aliases.join(', ') ?? '',
      photoPath: character?.photoPath,
      originalPhotoPath: character?.photoPath,
    });
    setMode('form');
  };

  const pickPhoto = async () => {
    if (!draft) {
      return;
    }
    try {
      const path = await pickTtsCharacterPhoto(draft.id);
      if (!path) {
        return;
      }
      discardUnsavedPhoto(draft);
      setDraft(current => current && { ...current, photoPath: path });
    } catch {
      showToast(getString('readerScreen.bottomSheet.ttsCharacterPhotoFailed'));
    }
  };

  const save = () => {
    if (!draft) {
      return;
    }
    const name = draft.name.trim().replace(/\s+/g, ' ');
    const aliases = parseTtsCharacterAliases(draft.aliases).filter(
      alias => alias.toLowerCase() !== name.toLowerCase(),
    );
    const problem = validateTtsCharacterDraft(
      { id: draft.id, name, aliases },
      characters,
    );
    if (problem) {
      const message =
        problem.type === 'nameRequired'
          ? getString('readerScreen.bottomSheet.ttsCharacterNameRequired')
          : getString('readerScreen.bottomSheet.ttsCharacterNameTaken', {
              name: problem.name,
            });
      setError(message);
      showToast(message);
      return;
    }

    const saved: TtsCharacter = {
      id: draft.id,
      name,
      aliases,
      photoPath: draft.photoPath,
      // Editing must not switch a character back on.
      enabled: characters.find(item => item.id === draft.id)?.enabled,
    };
    setTtsCharacterSettings({
      characters: draft.isNew
        ? [...characters, saved]
        : characters.map(item => (item.id === saved.id ? saved : item)),
    });
    if (
      draft.originalPhotoPath &&
      draft.originalPhotoPath !== draft.photoPath
    ) {
      void deleteTtsCharacterPhoto(draft.originalPhotoPath);
    }
    backToList();
  };

  const toggle = (id: string) =>
    setTtsCharacterSettings({
      characters: characters.map(item =>
        item.id === id ? { ...item, enabled: item.enabled === false } : item,
      ),
    });

  const target = characters.find(character => character.id === deleteId);

  const confirmDelete = () => {
    if (target) {
      setTtsCharacterSettings({
        characters: characters.filter(character => character.id !== target.id),
      });
      void deleteTtsCharacterPhoto(target.photoPath);
    }
    backToList();
  };

  const renderForm = (current: Draft) => (
    <>
      <Dialog.Title>{current.isNew ? strings.add : strings.edit}</Dialog.Title>
      <Dialog.Content>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            current.photoPath ? strings.changePhoto : strings.choosePhoto
          }
          onPress={pickPhoto}
          style={styles.photoPicker}
        >
          <TtsCharacterPhoto
            path={current.photoPath}
            iconSize={40}
            style={styles.photoPreview}
          />
        </Pressable>
        <Text
          onPress={pickPhoto}
          style={[styles.photoAction, { color: theme.primary }]}
        >
          {current.photoPath ? strings.changePhoto : strings.choosePhoto}
        </Text>
        <TextInput
          label={strings.name}
          value={current.name}
          onChangeText={name => {
            setError(undefined);
            setDraft({ ...current, name });
          }}
          autoCorrect={false}
          mode="outlined"
          error={error !== undefined}
          style={styles.input}
          theme={{ colors: { background: theme.surface } }}
        />
        <HelperText type="error" visible={error !== undefined}>
          {error}
        </HelperText>
        <TextInput
          label={strings.aliases}
          value={current.aliases}
          onChangeText={aliases => setDraft({ ...current, aliases })}
          autoCorrect={false}
          mode="outlined"
          style={styles.input}
          theme={{ colors: { background: theme.surface } }}
        />
        <HelperText type="info">{strings.aliasesHint}</HelperText>
      </Dialog.Content>
      <Dialog.Actions>
        <Dialog.Action onPress={closeForm}>
          {getString('common.cancel')}
        </Dialog.Action>
        <Dialog.Action onPress={save}>{getString('common.save')}</Dialog.Action>
      </Dialog.Actions>
    </>
  );

  const renderDelete = (character: TtsCharacter) => (
    <>
      <Dialog.Title>{getString('common.delete')}</Dialog.Title>
      <Dialog.Content>
        <Text style={{ color: theme.onSurface }}>
          {getString('readerScreen.bottomSheet.ttsCharacterDeleteConfirm', {
            name: character.name,
          })}
        </Text>
      </Dialog.Content>
      <Dialog.Actions>
        <Dialog.Action onPress={backToList}>
          {getString('common.cancel')}
        </Dialog.Action>
        <Dialog.Action tone="danger" onPress={confirmDelete}>
          {getString('common.delete')}
        </Dialog.Action>
      </Dialog.Actions>
    </>
  );

  const renderList = () => (
    <>
      <Dialog.Title>{strings.title}</Dialog.Title>
      <Dialog.Content>
        <Text style={[styles.sizeLabel, { color: theme.onSurface }]}>
          {strings.photoSize}: {dragSize ?? frameSize}
        </Text>
        <Slider
          value={frameSize}
          min={TTS_CHARACTER_FRAME_SIZE_MIN}
          max={maxFrameSize}
          step={FRAME_SIZE_STEP}
          accessibilityLabel={strings.photoSize}
          onValueChange={setDragSize}
          onSlidingComplete={value => {
            setDragSize(undefined);
            setTtsCharacterSettings({ frameSize: value });
          }}
        />
      </Dialog.Content>
      <Dialog.ScrollArea>
        <ScrollView style={styles.list}>
          {characters.length === 0 ? (
            <Text style={[styles.empty, { color: theme.onSurfaceVariant }]}>
              {strings.empty}
            </Text>
          ) : (
            characters.map(character => (
              <View key={character.id} style={styles.row}>
                <TtsCharacterPhoto
                  path={character.photoPath}
                  iconSize={20}
                  style={styles.thumb}
                />
                <View style={styles.rowText}>
                  <Text
                    numberOfLines={1}
                    style={[styles.rowName, { color: theme.onSurface }]}
                  >
                    {character.name}
                  </Text>
                  {character.aliases.length > 0 ? (
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.rowAliases,
                        { color: theme.onSurfaceVariant },
                      ]}
                    >
                      {character.aliases.join(', ')}
                    </Text>
                  ) : null}
                </View>
                <Switch
                  accessibilityLabel={character.name}
                  value={character.enabled !== false}
                  onValueChange={() => toggle(character.id)}
                />
                <IconButtonV2
                  name="pencil-outline"
                  accessibilityLabel={getString('common.edit')}
                  onPress={() => openForm(character)}
                  theme={theme}
                />
                <IconButtonV2
                  name="delete-outline"
                  accessibilityLabel={getString('common.delete')}
                  onPress={() => {
                    setDeleteId(character.id);
                    setMode('delete');
                  }}
                  theme={theme}
                />
              </View>
            ))
          )}
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Dialog.Action onPress={() => openForm()}>{strings.add}</Dialog.Action>
        <Dialog.Action onPress={dismiss}>
          {getString('common.close')}
        </Dialog.Action>
      </Dialog.Actions>
    </>
  );

  const renderContent = () => {
    if (mode === 'form' && draft) {
      return renderForm(draft);
    }
    if (mode === 'delete' && target) {
      return renderDelete(target);
    }
    return renderList();
  };

  return (
    <Dialog.Root
      visible={visible}
      onDismiss={dismiss}
      surfaceStyle={styles.surface}
    >
      {renderContent()}
    </Dialog.Root>
  );
};

export default TtsCharactersModal;

const styles = StyleSheet.create({
  surface: {
    maxHeight: '80%',
  },
  list: {
    maxHeight: 360,
  },
  sizeLabel: {
    fontSize: 14,
    marginBottom: 4,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    paddingVertical: 6,
  },
  thumb: {
    borderCurve: 'continuous',
    borderRadius: 12,
    height: 44,
    width: 44,
  },
  rowText: {
    flex: 1,
    marginHorizontal: 12,
  },
  rowName: {
    fontSize: 16,
  },
  rowAliases: {
    fontSize: 12,
    marginTop: 2,
  },
  empty: {
    fontSize: 14,
    padding: 20,
    textAlign: 'center',
  },
  photoPicker: {
    alignSelf: 'center',
  },
  photoPreview: {
    borderCurve: 'continuous',
    borderRadius: 20,
    height: 96,
    width: 96,
  },
  photoAction: {
    alignSelf: 'center',
    fontSize: 14,
    marginBottom: 12,
    marginTop: 8,
  },
  input: {
    marginBottom: 4,
  },
});
