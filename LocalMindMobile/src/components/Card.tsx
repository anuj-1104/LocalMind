/** Card — consistent surface container with border, elevation & smooth press feedback. */
import React, {useRef} from 'react';
import {
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import {useTheme} from '../theme/useTheme';
import {elevation, radius, spacing} from '../theme/spacing';
import {tokens} from '../theme/tokens';
import {hapticFeedback} from '../services/hapticService';
import {Platform} from 'react-native';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  elevated?: boolean;
  bordered?: boolean;
  padding?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}

export const Card: React.FC<CardProps> = ({
  children,
  style,
  onPress,
  elevated = false,
  bordered = true,
  padding = true,
  accessibilityLabel,
  testID,
}) => {
  const theme = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const shadow = elevated ? elevation(2, theme.colors.shadow) : elevation(0, theme.colors.shadow);

  const cardStyle = [
    styles.card,
    {
      backgroundColor: theme.colors.surfaceContainer,
      borderColor: bordered
        ? theme.dark
          ? '#232A3B'
          : theme.colors.outlineVariant
        : 'transparent',
      borderWidth: bordered ? 1 : 0,
    },
    padding && {padding: spacing.lg},
    elevated && shadow,
    style,
  ];

  if (onPress) {
    const handlePressIn = () => {
      hapticFeedback.lightTick();
      Animated.spring(scale, {
        toValue: 0.98,
        useNativeDriver: true,
        speed: 30,
        bounciness: 0,
      }).start();
    };

    const handlePressOut = () => {
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 30,
        bounciness: 4,
      }).start();
    };

    return (
      <Animated.View style={[{transform: [{scale}]}, styles.overflowWrapper]}>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          android_ripple={
            Platform.OS === 'android'
              ? tokens.ripple(theme.dark, false)
              : undefined
          }
          style={cardStyle}>
          {children}
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <View testID={testID} style={cardStyle}>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg, // 16px standard
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  overflowWrapper: {
    borderRadius: radius.lg, // 16px standard
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
});
