/**
 * SwipeableRow — Production-Grade Swipe-to-Reveal Container.
 * Supports smooth horizontal gesture panning with:
 * - Left swipe revealing quick Delete / Action button
 * - Spring snap physics and threshold haptic trigger
 * - Tap-to-close behavior on content press when open
 */
import React, { useRef } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  View,
  type ViewStyle,
  type StyleProp,
} from 'react-native';
import { Icon } from '../Icon';
import { AppText } from '../AppText';
import { PressableScale } from './PressableScale';
import { hapticFeedback } from '../../services/hapticService';
import { useTheme } from '../../theme/useTheme';

export interface SwipeableRowProps {
  children: React.ReactNode;
  onDelete?: () => void;
  deleteLabel?: string;
  actionWidth?: number;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}

export const SwipeableRow: React.FC<SwipeableRowProps> = ({
  children,
  onDelete,
  deleteLabel = 'Delete',
  actionWidth = 84,
  style,
  disabled = false,
}) => {
  const theme = useTheme();
  const translateX = useRef(new Animated.Value(0)).current;
  const isOpenRef = useRef(false);

  const snapTo = (toValue: number, openState: boolean) => {
    isOpenRef.current = openState;
    Animated.spring(translateX, {
      toValue,
      friction: 8,
      tension: 65,
      useNativeDriver: true,
    }).start();
  };

  const close = () => snapTo(0, false);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        if (disabled || !onDelete) return false;
        // Only trigger on horizontal swipe gesture
        return Math.abs(gestureState.dx) > 10 && Math.abs(gestureState.dy) < 10;
      },
      onPanResponderMove: (_, gestureState) => {
        if (disabled || !onDelete) return;
        const currentBase = isOpenRef.current ? -actionWidth : 0;
        let newX = currentBase + gestureState.dx;
        // Restrict bounds (cannot swipe right beyond 0, max swipe left: actionWidth * 1.3)
        if (newX > 0) newX = 0;
        if (newX < -actionWidth * 1.3) {
          // Elastic resistance
          newX = -actionWidth * 1.3 + (newX + actionWidth * 1.3) * 0.2;
        }
        translateX.setValue(newX);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (disabled || !onDelete) return;
        const currentBase = isOpenRef.current ? -actionWidth : 0;
        const totalX = currentBase + gestureState.dx;

        if (totalX < -actionWidth * 0.45) {
          hapticFeedback.lightTick();
          snapTo(-actionWidth, true);
        } else {
          snapTo(0, false);
        }
      },
      onPanResponderTerminate: () => {
        snapTo(0, false);
      },
    }),
  ).current;

  return (
    <View style={[styles.container, style]}>
      {/* Background Action Tray */}
      {onDelete && (
        <View style={[styles.actionTray, { width: actionWidth }]}>
          <PressableScale
            onPress={() => {
              hapticFeedback.lightTick();
              close();
              onDelete();
            }}
            accessibilityRole="button"
            accessibilityLabel={`${deleteLabel} item`}
            style={[styles.deleteButton, { backgroundColor: theme.colors.error }]}>
            <Icon name="trash-can-outline" size={20} color="#FFFFFF" />
            <AppText size={10} weight="bold" color="#FFFFFF" style={{ marginTop: 2 }}>
              {deleteLabel}
            </AppText>
          </PressableScale>
        </View>
      )}

      {/* Foreground Swipeable Content */}
      <Animated.View
        style={[
          styles.contentWrapper,
          {
            transform: [{ translateX }],
          },
        ]}
        {...panResponder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'hidden',
  },
  actionTray: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  deleteButton: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  contentWrapper: {
    zIndex: 2,
    width: '100%',
  },
});
