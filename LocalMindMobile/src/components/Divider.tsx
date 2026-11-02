/**
 * Semantic Divider component with optional text label and theme tokens.
 */
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export interface DividerProps {
  label?: string;
  vertical?: boolean;
  spacing?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export const Divider: React.FC<DividerProps> = ({
  label,
  vertical = false,
  spacing = 16,
  color,
  style,
}) => {
  const theme = useTheme();
  const dividerColor = color ?? theme.colors.outlineVariant;

  if (vertical) {
    return (
      <View
        style={[
          styles.verticalLine,
          {
            backgroundColor: dividerColor,
            marginHorizontal: spacing,
          },
          style,
        ]}
      />
    );
  }

  if (label) {
    return (
      <View style={[styles.labelContainer, { marginVertical: spacing }, style]}>
        <View style={[styles.line, { backgroundColor: dividerColor }]} />
        <AppText
          variant="caption"
          weight="medium"
          color={theme.colors.textSecondary}
          style={styles.label}>
          {label}
        </AppText>
        <View style={[styles.line, { backgroundColor: dividerColor }]} />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.line,
        {
          backgroundColor: dividerColor,
          marginVertical: spacing,
        },
        style,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  line: {
    height: 1,
    flex: 1,
    width: '100%',
  },
  verticalLine: {
    width: 1,
    height: '100%',
  },
  labelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  label: {
    marginHorizontal: 12,
  },
});

