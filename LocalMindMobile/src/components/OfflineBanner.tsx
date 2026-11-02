/**
 * Non-intrusive Offline Indicator Banner.
 * Slides down quietly at the top of the screen when disconnected, informing the user
 * that local AI & cached storage are active.
 */
import React, {useEffect, useRef} from 'react';
import {StyleSheet, Animated, View} from 'react-native';
import {useNetwork} from '../context/Providers';
import {AppText} from './AppText';
import {Icon} from './Icon';
import {useTheme} from '../theme/useTheme';
import {spacing} from '../theme/spacing';

export const OfflineBanner: React.FC = () => {
  const {isConnected} = useNetwork();
  const theme = useTheme();
  const animHeight = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(animHeight, {
      toValue: isConnected ? 0 : 36,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [isConnected, animHeight]);

  return (
    <Animated.View
      style={[
        styles.banner,
        {
          height: animHeight,
          backgroundColor: theme.dark ? '#3B1D28' : '#FFF4E0',
          borderBottomColor: theme.dark ? '#78350F' : '#FBBF24',
        },
      ]}>
      <View style={styles.content}>
        <Icon
          name="cloud-off-outline"
          size={16}
          color={theme.dark ? '#FBBF24' : '#D97706'}
        />
        <AppText
          size={12}
          weight="medium"
          color={theme.dark ? '#FDE68A' : '#92400E'}
          style={styles.text}>
          Server Disconnected — Check your connection to the backend server
        </AppText>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  banner: {
    width: '100%',
    overflow: 'hidden',
    borderBottomWidth: 1,
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  text: {
    marginLeft: spacing.xs + 2,
  },
});
