import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Clipboard from '@react-native-clipboard/clipboard';
import { MarkdownRenderer } from './MarkdownRenderer';
import { AppText } from '../AppText';
import { Icon } from '../Icon';
import { useTheme } from '../../theme/useTheme';
import { spacing } from '../../theme/spacing';
import type { ChatMessage } from '../../types/events';
import { formatRelativeTime } from '../../utils/format';
import { hapticFeedback } from '../../services/hapticService';
import { showToast } from '../../services/notificationService';

interface UserMessageProps {
  message: ChatMessage;
  onLongPress?: (message: ChatMessage) => void;
}

/**
 * Ultra-Modern User Message Bubble.
 * - Electric indigo-violet gradient pill with soft elevation & glow
 * - Anchor corner radius styling (22px with 6px bottom-right)
 * - Pure white high-legibility markdown text
 * - Tactile copy button and relative timestamp
 */
export const UserMessage: React.FC<UserMessageProps> = ({
  message,
  onLongPress,
}) => {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await Clipboard.setString(message.message);
      setCopied(true);
      hapticFeedback.lightTick();
      showToast('Prompt copied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Failed to copy');
    }
  };

  const gradientColors: string[] = theme.dark
    ? ['#4F46E5', '#6366F1']
    : ['#4338CA', '#4F46E5'];

  return (
    <View style={styles.container}>
      <Pressable
        onLongPress={() => {
          hapticFeedback.longPress();
          onLongPress?.(message);
        }}
        delayLongPress={350}
        accessibilityRole="text"
        accessibilityLabel={`User message: ${message.message}`}
        style={({ pressed }) => [
          styles.bubbleWrapper,
          pressed && { opacity: 0.92, transform: [{ scale: 0.99 }] },
        ]}>
        <LinearGradient
          colors={gradientColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.bubble,
            {
              borderColor: theme.dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.25)',
            },
          ]}>
          <MarkdownRenderer content={message.message} baseColor="#FFFFFF" />
        </LinearGradient>
      </Pressable>

      <View style={styles.footer}>
        <Pressable
          onPress={handleCopy}
          hitSlop={8}
          accessibilityLabel="Copy user message"
          style={styles.copyBtn}>
          <Icon
            name={copied ? 'check' : 'content-copy'}
            size={11.5}
            color={copied ? '#10B981' : theme.colors.textTertiary}
          />
        </Pressable>
        <AppText variant="caption" size={10.5} color={theme.colors.textTertiary}>
          {formatRelativeTime(message.timestamp)}
        </AppText>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'flex-end',
    marginBottom: spacing.md,
    maxWidth: '100%',
  },
  bubbleWrapper: {
    maxWidth: '86%',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 4,
  },
  bubble: {
    borderRadius: 22,
    borderBottomRightRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
    gap: 4,
    marginRight: 6,
  },
  copyBtn: {
    padding: 3,
  },
});
