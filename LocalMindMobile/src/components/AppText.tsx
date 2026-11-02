/** Accessible text component with the app's typography scale and zero Android clipping. */
import React from 'react';
import {Platform, StyleSheet, Text, TextProps, TextStyle, StyleProp} from 'react-native';
import {useTheme} from '../theme/useTheme';
import {fontFamily, fontSize, lineHeight, type FontSizeKey} from '../theme/typography';

export type TextVariant =
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'title'
  | 'heading'
  | 'subheading'
  | 'subtitle'
  | 'body'
  | 'bodySmall'
  | 'caption'
  | 'label'
  | 'button';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  size?: FontSizeKey | number;
  weight?: 'regular' | 'medium' | 'semibold' | 'bold' | 'black';
  color?: string;
  align?: 'auto' | 'left' | 'right' | 'center';
  style?: StyleProp<TextStyle>;
  children?: React.ReactNode;
}

export const AppText: React.FC<AppTextProps> = ({
  variant = 'body',
  size,
  weight = 'regular',
  color,
  align,
  style,
  children,
  ...rest
}) => {
  const theme = useTheme();

  const effectiveFontSize =
    size !== undefined
      ? typeof size === 'number'
        ? size
        : fontSize[size]
      : undefined;

  const fontFam = fontFamily[weight];
  const isCustomTtf = typeof fontFam === 'string' && fontFam.startsWith('Inter');
  const baseFontWeight =
    weight === 'bold' || weight === 'black'
      ? '700'
      : weight === 'semibold'
      ? '600'
      : weight === 'medium'
      ? '500'
      : '400';

  const base: TextStyle = {
    fontFamily: fontFam,
    fontWeight: Platform.OS === 'android' && isCustomTtf ? undefined : baseFontWeight,
    color: color ?? theme.colors.textPrimary,
    fontSize: effectiveFontSize ?? fontSize.md,
    textAlign: align,
    includeFontPadding: false,
  };

  let variantStyle: TextStyle;
  switch (variant) {
    case 'display':
      variantStyle = {
        fontSize: effectiveFontSize ?? 32,
        lineHeight: (effectiveFontSize ?? 32) * lineHeight.tight,
        fontFamily: fontFamily.bold,
        letterSpacing: -0.8,
      };
      break;
    case 'h1':
      variantStyle = {
        fontSize: effectiveFontSize ?? 26,
        lineHeight: (effectiveFontSize ?? 26) * lineHeight.tight,
        fontFamily: fontFamily.bold,
        letterSpacing: -0.4,
      };
      break;
    case 'h2':
    case 'heading':
      variantStyle = {
        fontSize: effectiveFontSize ?? 20,
        lineHeight: (effectiveFontSize ?? 20) * lineHeight.normal,
        fontFamily: fontFamily.semibold,
        letterSpacing: -0.2,
      };
      break;
    case 'h3':
      variantStyle = {
        fontSize: effectiveFontSize ?? 17,
        lineHeight: (effectiveFontSize ?? 17) * lineHeight.normal,
        fontFamily: fontFamily.semibold,
        letterSpacing: -0.1,
      };
      break;
    case 'title':
      variantStyle = {
        fontSize: effectiveFontSize ?? fontSize['2xl'],
        lineHeight: (effectiveFontSize ?? fontSize['2xl']) * lineHeight.normal,
        fontFamily: fontFamily.bold,
        letterSpacing: -0.4,
      };
      break;
    case 'subheading':
    case 'subtitle':
      variantStyle = {
        fontSize: effectiveFontSize ?? fontSize.lg,
        lineHeight: (effectiveFontSize ?? fontSize.lg) * lineHeight.normal,
        fontFamily: fontFamily.semibold,
        letterSpacing: -0.1,
      };
      break;
    case 'bodySmall':
      variantStyle = {
        fontSize: effectiveFontSize ?? fontSize.sm,
        lineHeight: (effectiveFontSize ?? fontSize.sm) * lineHeight.relaxed,
        fontFamily: fontFamily.regular,
        letterSpacing: 0.0,
      };
      break;
    case 'button':
      variantStyle = {
        fontSize: effectiveFontSize ?? fontSize.base,
        lineHeight: (effectiveFontSize ?? fontSize.base) * lineHeight.normal,
        fontFamily: fontFamily.medium,
        letterSpacing: 0.1,
      };
      break;
    case 'label':
      variantStyle = {
        fontSize: effectiveFontSize ?? fontSize.xs,
        fontFamily: fontFamily.semibold,
        letterSpacing: 0.5,
      };
      break;
    case 'caption':
      variantStyle = {
        fontSize: effectiveFontSize ?? fontSize.xs,
        color: color ?? theme.colors.textSecondary,
        letterSpacing: 0.1,
      };
      break;
    case 'body':
    default:
      variantStyle = {
        fontSize: effectiveFontSize ?? fontSize.md,
        lineHeight: (effectiveFontSize ?? fontSize.md) * lineHeight.relaxed,
        fontFamily: fontFamily.regular,
      };
      break;
  }

  let resolvedStyle = StyleSheet.flatten([base, variantStyle, style]) as TextStyle;
  if (Platform.OS === 'android' && isCustomTtf && resolvedStyle) {
    const styleWithoutWeight = {...resolvedStyle};
    delete (styleWithoutWeight as any).fontWeight;
    resolvedStyle = styleWithoutWeight;
  }

  return (
    <Text {...rest} style={resolvedStyle}>
      {children}
    </Text>
  );
};
