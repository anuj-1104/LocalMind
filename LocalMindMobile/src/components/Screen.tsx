/** Screen scaffold — safe area + background + optional scroll. */
import React from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  ViewStyle,
  StyleProp,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTheme} from '../theme/useTheme';
import {layout} from '../theme/spacing';

interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  keyboardAvoiding?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  refreshing?: boolean;
  onRefresh?: () => void;
  testID?: string;
  edges?: readonly ('top' | 'right' | 'bottom' | 'left')[];
}

export const Screen: React.FC<ScreenProps> = ({
  children,
  scroll = false,
  keyboardAvoiding = false,
  contentContainerStyle,
  style,
  refreshing,
  onRefresh,
  testID,
  edges = ['top', 'bottom'],
}) => {
  const theme = useTheme();
  const inner = (
    <View style={[styles.inner, {backgroundColor: theme.colors.background}, style, contentContainerStyle]} testID={testID}>
      {children}
    </View>
  );

  let body: React.ReactNode = inner;
  if (scroll) {
    body = (
      <ScrollView
        contentContainerStyle={[styles.scrollContent, contentContainerStyle]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={!!refreshing}
              onRefresh={onRefresh}
              tintColor={theme.colors.primary}
            />
          ) : undefined
        }>
        {children}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, {backgroundColor: theme.colors.background}]} edges={edges}>
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: {flex: 1},
  flex: {flex: 1},
  inner: {flex: 1},
  scrollContent: {flexGrow: 1, padding: layout.screenPadding},
});
