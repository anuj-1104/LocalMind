/** Loading states — spinner and animated pulsing skeleton placeholders. */
import React, {useEffect, useRef} from 'react';
import {
  ActivityIndicator,
  Animated,
  DimensionValue,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useTheme} from '../theme/useTheme';
import {radius, spacing} from '../theme/spacing';

export const Spinner: React.FC<{color?: string; size?: 'small' | 'large'}> = ({color, size = 'large'}) => {
  const theme = useTheme();
  return <ActivityIndicator size={size} color={color ?? theme.colors.primary} style={styles.spinner} />;
};

export const Skeleton: React.FC<{
  width?: DimensionValue;
  height?: DimensionValue;
  style?: StyleProp<ViewStyle>;
  rounded?: boolean;
}> = ({
  width = '100%',
  height = 14,
  style,
  rounded = true,
}) => {
  const theme = useTheme();
  const translateX = useRef(new Animated.Value(-1)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.timing(translateX, {
        toValue: 2,
        duration: 1300,
        useNativeDriver: true,
      }),
    );
    anim.start();
    return () => anim.stop();
  }, [translateX]);

  const shimmerTranslate = translateX.interpolate({
    inputRange: [-1, 2],
    outputRange: [-180, 360],
  });

  const baseBg = theme.dark ? '#1B1C26' : '#E2E8F0';
  const highlightColor = theme.dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.65)';

  return (
    <View
      style={[
        {
          width,
          height,
          backgroundColor: baseBg,
          borderRadius: rounded ? radius.sm : 0,
          overflow: 'hidden',
        },
        style,
      ]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFillObject,
          {
            transform: [{ translateX: shimmerTranslate }],
            width: '100%',
          },
        ]}>
        <LinearGradient
          colors={['transparent', highlightColor, 'transparent']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>
    </View>
  );
};

/** Full-screen centered loader. */
export const LoadingView: React.FC<{style?: StyleProp<ViewStyle>}> = ({style}) => {
  const theme = useTheme();
  return (
    <View style={[styles.center, {backgroundColor: theme.colors.background}, style]} testID="loading-view">
      <Spinner />
    </View>
  );
};

/** List skeleton (5 rows). */
export const ListSkeleton: React.FC = () => {
  const theme = useTheme();
  return (
    <View style={styles.list}>
      {Array.from({length: 5}).map((_, i) => (
        <View
          key={i}
          style={[
            styles.row,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              borderWidth: 1,
            },
          ]}>
          <Skeleton width={44} height={44} style={{borderRadius: radius.md}} />
          <View style={styles.rowText}>
            <Skeleton width="65%" height={16} />
            <Skeleton width="40%" height={12} />
          </View>
        </View>
      ))}
    </View>
  );
};

/** Document List Skeleton with badge and progress bar placeholders. */
export const DocumentListSkeleton: React.FC<{count?: number}> = ({count = 4}) => {
  const theme = useTheme();
  return (
    <View style={styles.list}>
      {Array.from({length: count}).map((_, i) => (
        <View
          key={i}
          style={[
            styles.docRow,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}>
          <Skeleton width={40} height={40} style={{borderRadius: radius.md}} />
          <View style={{flex: 1, gap: 6}}>
            <Skeleton width="75%" height={15} />
            <View style={{flexDirection: 'row', gap: 8}}>
              <Skeleton width={50} height={10} />
              <Skeleton width={40} height={10} />
            </View>
          </View>
          <Skeleton width={24} height={24} style={{borderRadius: 12}} />
        </View>
      ))}
    </View>
  );
};

/** Card Grid Skeleton for Home tools and Workspace notebooks. */
export const CardGridSkeleton: React.FC<{count?: number}> = ({count = 4}) => {
  const theme = useTheme();
  return (
    <View style={styles.grid}>
      {Array.from({length: count}).map((_, i) => (
        <View
          key={i}
          style={[
            styles.gridCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}>
          <Skeleton width={36} height={36} style={{borderRadius: radius.sm}} />
          <Skeleton width="80%" height={14} style={{marginTop: 8}} />
          <Skeleton width="50%" height={11} style={{marginTop: 4}} />
        </View>
      ))}
    </View>
  );
};

/** Chat Message Skeleton simulating conversational message bubbles. */
export const ChatMessageSkeleton: React.FC = () => {
  const theme = useTheme();
  return (
    <View style={styles.chatSkeletonContainer}>
      <View style={[styles.chatBubbleSkeleton, styles.userBubble, {backgroundColor: theme.colors.surfaceContainerHigh}]}>
        <Skeleton width="70%" height={14} />
      </View>
      <View style={[styles.chatBubbleSkeleton, styles.aiBubble, {backgroundColor: theme.colors.surface, borderColor: theme.colors.border}]}>
        <Skeleton width="90%" height={14} />
        <Skeleton width="80%" height={14} style={{marginTop: 6}} />
        <Skeleton width="45%" height={14} style={{marginTop: 6}} />
      </View>
    </View>
  );
};

/** Dashboard Skeleton for Home screen widgets and tools. */
export const DashboardSkeleton: React.FC = () => {
  const theme = useTheme();
  return (
    <View style={{padding: spacing.md, gap: spacing.md}}>
      <View style={[styles.heroSkeleton, {backgroundColor: theme.colors.surface, borderColor: theme.colors.border}]}>
        <Skeleton width={48} height={48} style={{borderRadius: 24, marginBottom: 12}} />
        <Skeleton width="60%" height={18} style={{marginBottom: 8}} />
        <Skeleton width="85%" height={13} />
      </View>
      <CardGridSkeleton />
    </View>
  );
};

const styles = StyleSheet.create({
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  spinner: {padding: spacing.lg},
  list: {padding: spacing.md, gap: spacing.sm},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    gap: spacing.md,
  },
  rowText: {flex: 1, gap: spacing.sm},
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  gridCard: {
    width: '48%',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    minHeight: 100,
  },
  chatSkeletonContainer: {
    padding: spacing.md,
    gap: spacing.md,
  },
  chatBubbleSkeleton: {
    padding: spacing.md,
    borderRadius: radius.lg,
    maxWidth: '85%',
  },
  userBubble: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: radius.xs,
  },
  aiBubble: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: radius.xs,
    borderWidth: 1,
  },
  heroSkeleton: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
});
