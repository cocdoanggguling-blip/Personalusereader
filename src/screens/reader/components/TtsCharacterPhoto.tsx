import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import MaterialCommunityIcons from '@react-native-vector-icons/material-design-icons';

import { useTheme } from '@hooks/persisted';
import { ttsCharacterPhotoUri } from '../utils/ttsCharacterPhotos';

interface TtsCharacterPhotoProps {
  path?: string;
  iconSize: number;
  style?: StyleProp<ViewStyle>;
}

/** A character photo that shows an icon when the file is missing or broken. */
const TtsCharacterPhoto = ({
  path,
  iconSize,
  style,
}: TtsCharacterPhotoProps) => {
  const theme = useTheme();
  const [failedPath, setFailedPath] = useState<string>();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.surfaceVariant },
        style,
      ]}
    >
      {path && failedPath !== path ? (
        <Image
          source={{ uri: ttsCharacterPhotoUri(path) }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          onError={() => setFailedPath(path)}
        />
      ) : (
        <MaterialCommunityIcons
          name={path ? 'image-broken-variant' : 'account-circle-outline'}
          size={iconSize}
          color={theme.onSurfaceVariant}
        />
      )}
    </View>
  );
};

export default TtsCharacterPhoto;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
