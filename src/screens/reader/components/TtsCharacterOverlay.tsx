import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { TtsPlaybackState, TtsProgress } from '@modules/nitro-tts';
import {
  useAppSettings,
  useTheme,
  useTtsCharacterSettings,
  type TtsCharacter,
} from '@hooks/persisted';

import TtsCharacterPhoto from './TtsCharacterPhoto';
import { useTtsCharacterPresence } from '../hooks/useTtsCharacterPresence';

const EDGE_MARGIN = 8;
const FADE_DURATION_MS = 180;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max));

const toPixel = (fraction: number, min: number, max: number) =>
  min + clamp(fraction, 0, 1) * Math.max(0, max - min);

const toFraction = (pixel: number, min: number, max: number) =>
  max > min ? clamp((pixel - min) / (max - min), 0, 1) : 0;

interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface TtsCharacterOverlayProps {
  state: TtsPlaybackState;
  progress: TtsProgress;
  queueRef: { readonly current: string[] };
}

/**
 * A small draggable photo of the character named in the paragraph being read.
 * Only the frame takes touches; everything around it reaches the reader.
 */
const TtsCharacterOverlay = ({
  state,
  progress,
  queueRef,
}: TtsCharacterOverlayProps) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { reduceAppAnimations = false } = useAppSettings();
  const {
    showPhoto,
    characters,
    framePosition,
    frameSize,
    setTtsCharacterSettings,
  } = useTtsCharacterSettings();
  const character = useTtsCharacterPresence({
    characters,
    enabled: showPhoto,
    state,
    progress,
    queueRef,
  });

  const [area, setArea] = useState<{ width: number; height: number } | null>(
    null,
  );
  // Kept after the character goes away, so the frame can fade out.
  const [lastCharacter, setLastCharacter] = useState<TtsCharacter | null>(null);
  useEffect(() => {
    if (character) {
      setLastCharacter(character);
    }
  }, [character]);
  const shown = character ?? lastCharacter;
  const visible = character !== null;

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const opacity = useSharedValue(0);

  // Square until it reaches a screen edge, then it keeps growing along the
  // other axis, so the largest sizes fill the whole reader area.
  const availableWidth = Math.max(
    0,
    (area?.width ?? 0) - insets.left - insets.right - EDGE_MARGIN * 2,
  );
  const availableHeight = Math.max(
    0,
    (area?.height ?? 0) - insets.top - insets.bottom - EDGE_MARGIN * 2,
  );
  const frameWidth = Math.min(frameSize, availableWidth);
  const frameHeight = Math.min(frameSize, availableHeight);

  const bounds = useMemo<Bounds>(
    () => ({
      minX: insets.left + EDGE_MARGIN,
      maxX: (area?.width ?? 0) - insets.right - frameWidth - EDGE_MARGIN,
      minY: insets.top + EDGE_MARGIN,
      maxY: (area?.height ?? 0) - insets.bottom - frameHeight - EDGE_MARGIN,
    }),
    [
      area,
      frameHeight,
      frameWidth,
      insets.bottom,
      insets.left,
      insets.right,
      insets.top,
    ],
  );
  const boundsRef = useRef(bounds);
  const saveRef = useRef(setTtsCharacterSettings);
  const draggingRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0 });
  useEffect(() => {
    boundsRef.current = bounds;
    saveRef.current = setTtsCharacterSettings;
  });

  const fractionX = framePosition?.x ?? 1;
  const fractionY = framePosition?.y ?? 0;
  useEffect(() => {
    if (!area || draggingRef.current) {
      return;
    }
    x.value = toPixel(fractionX, bounds.minX, bounds.maxX);
    y.value = toPixel(fractionY, bounds.minY, bounds.maxY);
  }, [area, bounds, fractionX, fractionY, x, y]);

  useEffect(() => {
    opacity.value = withTiming(visible ? 1 : 0, {
      duration: reduceAppAnimations ? 0 : FADE_DURATION_MS,
    });
  }, [opacity, reduceAppAnimations, visible]);

  const finishDrag = useCallback(() => {
    draggingRef.current = false;
    const { minX, maxX, minY, maxY } = boundsRef.current;
    saveRef.current({
      framePosition: {
        x: toFraction(x.value, minX, maxX),
        y: toFraction(y.value, minY, maxY),
      },
    });
  }, [x, y]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          draggingRef.current = true;
          startRef.current = { x: x.value, y: y.value };
        },
        onPanResponderMove: (_event, gesture) => {
          const { minX, maxX, minY, maxY } = boundsRef.current;
          x.value = clamp(startRef.current.x + gesture.dx, minX, maxX);
          y.value = clamp(startRef.current.y + gesture.dy, minY, maxY);
        },
        onPanResponderRelease: finishDrag,
        onPanResponderTerminate: finishDrag,
      }),
    [finishDrag, x, y],
  );

  const frameStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setArea(current =>
      current?.width === width && current.height === height
        ? current
        : { width, height },
    );
  }, []);

  if (!showPhoto || characters.length === 0) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      onLayout={onLayout}
    >
      {area && shown ? (
        <Animated.View
          {...panResponder.panHandlers}
          accessibilityLabel={shown.name}
          accessibilityRole="image"
          pointerEvents={visible ? 'auto' : 'none'}
          style={[
            styles.frame,
            {
              borderColor: theme.outline,
              backgroundColor: theme.surface,
              width: frameWidth,
              height: frameHeight,
            },
            frameStyle,
          ]}
        >
          <TtsCharacterPhoto
            path={shown.photoPath}
            iconSize={Math.round(Math.min(frameWidth, frameHeight) * 0.45)}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  );
};

export default TtsCharacterOverlay;

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    elevation: 4,
    overflow: 'hidden',
  },
});
