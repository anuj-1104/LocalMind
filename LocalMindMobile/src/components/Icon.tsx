/** Icon wrapper around react-native-vector-icons. */
import React from 'react';
import {StyleSheet} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  style?: object;
}

/** Accessible icon with sensible default size/touch target. */
export const Icon: React.FC<IconProps> = ({name, size = 22, color, style}) => {
  if (!name) return null;
  return (
    <MaterialCommunityIcons
      name={name}
      size={size}
      color={color}
      style={[styles.icon, style]}
      accessibilityElementsHidden
    />
  );
};

const styles = StyleSheet.create({
  icon: {textAlign: 'center'},
});
