import * as DocumentPicker from 'expo-document-picker';

import NativeFile from '@modules/native-file';

const extensionOf = (asset: DocumentPicker.DocumentPickerAsset) => {
  const candidates = [
    asset.name?.split('.').pop(),
    asset.mimeType?.split('/')[1],
  ];
  const extension = candidates
    .map(candidate => candidate?.toLowerCase())
    .find(candidate => candidate && /^[a-z0-9]{2,5}$/.test(candidate));
  return extension ?? 'jpg';
};

/**
 * Lets the user choose an image and copies it into the app's own storage, so
 * the photo outlives the original file. Resolves to the copy's path, or
 * `undefined` when the picker was dismissed.
 */
export const pickTtsCharacterPhoto = async (characterId: string) => {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/*',
    copyToCacheDirectory: false,
  });
  const asset = result.canceled ? undefined : result.assets?.[0];
  if (!asset) {
    return undefined;
  }

  const directory = `${NativeFile.DocumentDirectoryPath}/TtsCharacters`;
  if (!(await NativeFile.exists(directory))) {
    await NativeFile.mkdir(directory);
  }
  // A new name per pick keeps the image cache from showing the old photo.
  const destination = `${directory}/${characterId}-${Date.now()}.${extensionOf(asset)}`;
  await NativeFile.copyFile(asset.uri, destination);
  return destination;
};

export const deleteTtsCharacterPhoto = async (path?: string) => {
  if (!path) {
    return;
  }
  try {
    await NativeFile.unlink(path);
  } catch {
    // The file is already gone.
  }
};

export const ttsCharacterPhotoUri = (path: string) =>
  path.startsWith('file://') ? path : `file://${path}`;
