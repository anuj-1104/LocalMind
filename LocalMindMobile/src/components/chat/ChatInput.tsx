import React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { AppText } from '../AppText';
import { Icon } from '../Icon';
import { AudioWaveform } from '../AudioWaveform';
import { PressableScale } from '../PressableScale';
import { useTheme } from '../../theme/useTheme';
import { radius, spacing } from '../../theme/spacing';
import { getFileTypeInfo } from '../../utils/fileIcons';
import type { DocumentInfo } from '../../types/api';

interface ChatInputProps {
  input: string;
  setInput: (text: string) => void;
  onSend: (text?: string) => void;
  onStop: () => void;
  isGenerating: boolean;
  isListening: boolean;
  toggleListening: () => void;
  attachedDoc: DocumentInfo | null;
  onOpenAttach: () => void;
  onDetachDoc: () => void;
  hasMessages: boolean;
  onMakeSlides?: () => void;
  isKeyboardVisible: boolean;
  bottomInset: number;
  isInsideTab?: boolean;
}

/**
 * ChatGPT-Style Modern Message Input Area.
 * Features:
 * - Dynamic rounded multiline text input
 * - High-contrast circular Send button (↑) and Stop generation button (■)
 * - Quick action shelf: Attach Doc, Air-Gapped Local badge, Voice, Clear draft
 * - Contextual quick prompt chips: Summarize Chat, Key Takeaways, Make Slides
 * - Real-time Voice dictation waveform banner
 * - Comfortable keyboard awareness & Android navigation bar spacing
 */
export const ChatInput: React.FC<ChatInputProps> = ({
  input,
  setInput,
  onSend,
  onStop,
  isGenerating,
  isListening,
  toggleListening,
  attachedDoc,
  onOpenAttach,
  onDetachDoc,
  hasMessages,
  onMakeSlides,
  isKeyboardVisible,
  bottomInset,
  isInsideTab = false,
}) => {
  const theme = useTheme();
  const docTypeInfo = attachedDoc ? getFileTypeInfo(attachedDoc.original_filename) : null;

  return (
    <View style={styles.outerWrap}>
      {/* 1-Click Quick Action Chips (Active Conversation) */}
      {hasMessages && !isGenerating && !isListening ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.quickChipsScroll}
          contentContainerStyle={styles.quickChipsBar}
          keyboardShouldPersistTaps="handled">
          <Pressable
            onPress={() => onSend('Summarize the key points and highlights of our conversation in 3 concise bullets.')}
            style={({ pressed }) => [
              styles.quickChip,
              {
                backgroundColor: theme.dark ? '#18181B' : theme.colors.surfaceContainerHigh,
                borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
              },
              pressed && { opacity: 0.8 },
            ]}>
            <Icon name="lightning-bolt" size={13} color={theme.colors.primary} />
            <AppText size={12} weight="medium">⚡ Summarize Chat</AppText>
          </Pressable>

          <Pressable
            onPress={() => onSend('What are the critical takeaways and actionable next steps?')}
            style={({ pressed }) => [
              styles.quickChip,
              {
                backgroundColor: theme.dark ? '#18181B' : theme.colors.surfaceContainerHigh,
                borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
              },
              pressed && { opacity: 0.8 },
            ]}>
            <Icon name="check-decagram-outline" size={13} color="#10B981" />
            <AppText size={12} weight="medium">💡 Key Takeaways</AppText>
          </Pressable>

          {onMakeSlides ? (
            <Pressable
              onPress={onMakeSlides}
              style={({ pressed }) => [
                styles.quickChip,
                {
                  backgroundColor: theme.dark ? '#18181B' : theme.colors.surfaceContainerHigh,
                  borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
                },
                pressed && { opacity: 0.8 },
              ]}>
              <Icon name="presentation-play" size={13} color="#8B5CF6" />
              <AppText size={12} weight="medium">📊 Make Slides</AppText>
            </Pressable>
          ) : null}

          <Pressable
            onPress={toggleListening}
            style={({ pressed }) => [
              styles.quickChip,
              {
                backgroundColor: theme.dark ? '#18181B' : theme.colors.surfaceContainerHigh,
                borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
              },
              pressed && { opacity: 0.8 },
            ]}>
            <Icon name="microphone" size={13} color="#0EA5A6" />
            <AppText size={12} weight="medium">🎙️ Voice Mode</AppText>
          </Pressable>

          <Pressable
            onPress={() => onSend('What are the next recommended questions or topics to explore?')}
            style={({ pressed }) => [
              styles.quickChip,
              {
                backgroundColor: theme.dark ? '#18181B' : theme.colors.surfaceContainerHigh,
                borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : theme.colors.outlineVariant,
              },
              pressed && { opacity: 0.8 },
            ]}>
            <Icon name="help-circle-outline" size={13} color="#F59E0B" />
            <AppText size={12} weight="medium">❓ Next Questions</AppText>
          </Pressable>
        </ScrollView>
      ) : null}

      {/* Real-time Voice Waveform Banner */}
      {isListening ? (
        <View
          style={[
            styles.listeningBar,
            {
              backgroundColor: theme.dark ? '#18181B' : theme.colors.surfaceContainerHigh,
              borderColor: `${theme.colors.error}55`,
            },
          ]}>
          <AudioWaveform isActive barCount={9} color={theme.colors.error} maxHeight={20} />
          <AppText size={12} weight="bold" color={theme.colors.error} style={{ flex: 1, marginLeft: 8 }}>
            Listening... Speak clearly or tap mic to stop
          </AppText>
        </View>
      ) : null}

      {/* Bottom Input Container */}
      <View
        style={[
          styles.inputContainer,
          {
            backgroundColor: theme.colors.surface,
            borderTopColor: theme.colors.divider,
            borderTopWidth: 1,
            paddingBottom: isKeyboardVisible ? 8 : (isInsideTab ? 8 : Math.max(bottomInset, 8)),
          },
        ]}>
        {/* Attached Document Card (ChatGPT / Claude style) */}
        {attachedDoc && docTypeInfo ? (
          <View style={styles.attachedDocRow}>
            <View
              style={[
                styles.attachedDocCard,
                {
                  backgroundColor: theme.dark ? '#181924' : theme.colors.surfaceContainerHigh,
                  borderColor: theme.dark ? 'rgba(133, 133, 255, 0.35)' : `${theme.colors.primary}40`,
                },
              ]}>
              <View
                style={[
                  styles.attachedDocIconBox,
                  { backgroundColor: docTypeInfo.bgColor },
                ]}>
                <Icon
                  name={docTypeInfo.icon}
                  size={16}
                  color={docTypeInfo.color}
                />
              </View>

              <View style={styles.attachedDocInfo}>
                <AppText
                  size={12}
                  weight="bold"
                  numberOfLines={1}
                  ellipsizeMode="middle"
                  color={theme.colors.textPrimary}
                  style={styles.attachedDocTitle}>
                  {attachedDoc.original_filename}
                </AppText>
                <AppText
                  size={10.5}
                  color={theme.colors.textSecondary}
                  numberOfLines={1}>
                  {docTypeInfo.label} • Grounded
                </AppText>
              </View>

              <Pressable
                onPress={onDetachDoc}
                hitSlop={8}
                style={[
                  styles.detachBtn,
                  {
                    backgroundColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Detach document">
                <Icon name="close" size={13} color={theme.colors.textSecondary} />
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Primary ChatGPT-Style Input Bar */}
        <View style={styles.primaryInputRow}>
          {/* Paperclip / Attach Document Button */}
          <PressableScale
            onPress={onOpenAttach}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Attach document"
            style={[
              styles.attachCircleBtn,
              {
                backgroundColor: attachedDoc ? `${theme.colors.primary}18` : (theme.dark ? '#1B1C26' : theme.colors.surfaceContainerHigh),
                borderColor: attachedDoc ? theme.colors.primary : (theme.dark ? '#292933' : theme.colors.outlineVariant),
              },
            ]}>
            <Icon
              name="paperclip"
              size={20}
              color={attachedDoc ? theme.colors.primary : theme.colors.textSecondary}
            />
          </PressableScale>

          {/* Text Input Container with optional inline clear */}
          <View
            style={[
              styles.inputWrapper,
              {
                backgroundColor: theme.dark ? '#1B1C26' : theme.colors.surfaceContainerHigh,
                borderColor: theme.dark ? '#292933' : theme.colors.outlineVariant,
              },
            ]}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={
                attachedDoc
                  ? 'Ask anything...'
                  : 'Message LocalMind...'
              }
              placeholderTextColor={theme.colors.textTertiary}
              multiline
              maxLength={2000}
              style={[
                styles.primaryTextInput,
                {
                  color: theme.colors.textPrimary,
                },
              ]}
              testID="chat-input"
            />
            {input.length > 0 && (
              <Pressable
                onPress={() => setInput('')}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Clear message"
                style={styles.clearBtn}>
                <Icon name="close-circle" size={16} color={theme.colors.textSecondary} />
              </Pressable>
            )}
          </View>

          {/* Right Action Button: Generating -> Stop (■) | Listening -> Stop Mic | Text typed -> Send (↑) | Empty -> Mic (🎤) */}
          {isGenerating ? (
            <PressableScale
              onPress={onStop}
              accessibilityLabel="Stop generating"
              style={[
                styles.sendCircleBtn,
                {
                  backgroundColor: '#FFFFFF',
                },
              ]}>
              <View
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 2.5,
                  backgroundColor: '#09090B',
                }}
              />
            </PressableScale>
          ) : isListening ? (
            <PressableScale
              onPress={toggleListening}
              accessibilityLabel="Stop voice input"
              style={[
                styles.sendCircleBtn,
                {
                  backgroundColor: theme.colors.error,
                },
              ]}>
              <Icon name="microphone-off" size={20} color="#FFFFFF" />
            </PressableScale>
          ) : input.trim() ? (
            <PressableScale
              onPress={() => onSend()}
              accessibilityLabel="Send message"
              style={styles.sendCircleBtn}>
              <LinearGradient
                colors={['#4F46E5', '#6366F1']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.sendGradientFill}>
                <Icon
                  name="arrow-up"
                  size={20}
                  color="#FFFFFF"
                />
              </LinearGradient>
            </PressableScale>
          ) : (
            <PressableScale
              onPress={toggleListening}
              accessibilityLabel="Voice input"
              style={[
                styles.sendCircleBtn,
                {
                  backgroundColor: theme.dark ? '#1B1C26' : theme.colors.surfaceContainerHigh,
                  borderColor: theme.dark ? '#292933' : theme.colors.outlineVariant,
                  borderWidth: 1,
                },
              ]}>
              <Icon
                name="microphone"
                size={20}
                color={theme.colors.primary}
              />
            </PressableScale>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrap: {
    width: '100%',
  },
  quickChipsScroll: {
    maxHeight: 44,
  },
  quickChipsBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  listeningBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.md,
    marginBottom: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  inputContainer: {
    paddingHorizontal: spacing.md,
    paddingTop: 8,
  },
  attachedDocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  attachedDocCard: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.md,
    borderWidth: 1,
    paddingVertical: 5,
    paddingHorizontal: 8,
    maxWidth: '100%',
    gap: 8,
  },
  attachedDocIconBox: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachedDocInfo: {
    flexShrink: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  attachedDocTitle: {
    maxWidth: 165,
  },
  detachBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  primaryInputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  attachCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  inputWrapper: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  primaryTextInput: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? 6 : 8,
    paddingBottom: Platform.OS === 'android' ? 6 : 8,
    paddingHorizontal: 0,
    fontSize: 14.5,
    lineHeight: 20,
    textAlignVertical: 'center',
  },
  clearBtn: {
    padding: 4,
    marginLeft: 4,
  },
  sendCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sendGradientFill: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
