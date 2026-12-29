/** Screen scaffold — safe area + background + optional scroll. */
import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTheme} from '../theme/useTheme';
import {layout} from '../theme/spacing';

interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  keyboardAvoiding?: boolean;
  transparent?: boolean;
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
  transparent = false,
  contentContainerStyle,
  style,
  refreshing,
  onRefresh,
  testID,
  edges = ['top', 'bottom'],
}) => {
  const theme = useTheme();
  const bgColor = transparent ? 'transparent' : theme.colors.background;
  const inner = (
    <View style={[styles.inner, {backgroundColor: bgColor}, style, contentContainerStyle]} testID={testID}>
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
    <SafeAreaView style={[styles.safe, {backgroundColor: bgColor}]} edges={edges}>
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
