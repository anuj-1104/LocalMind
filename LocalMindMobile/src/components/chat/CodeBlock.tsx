import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { Icon } from '../Icon';
import { useTheme } from '../../theme/useTheme';
import { fontFamily } from '../../theme/typography';
import { radius, spacing } from '../../theme/spacing';
import { showToast } from '../../services/notificationService';
import { hapticFeedback } from '../../services/hapticService';

interface CodeBlockProps {
  code: string;
  language?: string;
}

/**
 * Modern ChatGPT-style syntax code block.
 * Features:
 * - Dedicated dark header with language badge
 * - 1-tap Copy code action with instant visual checkmark feedback
 * - Horizontally scrollable code container
 * - Monospace typography with crisp line heights
 */
export const CodeBlock: React.FC<CodeBlockProps> = ({ code, language }) => {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    try {
      await Clipboard.setString(code);
      setCopied(true);
      hapticFeedback.lightTick();
      showToast('Code copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Failed to copy code');
    }
  };

  const displayLang = language?.toLowerCase().trim() || 'code';

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: theme.dark ? '#121215' : '#1E2330',
          borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : '#2D3548',
        },
      ]}>
      {/* Code Block Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.dark ? '#18181B' : '#272E3F',
            borderColor: theme.dark ? 'rgba(255, 255, 255, 0.08)' : '#323B50',
          },
        ]}>
        <View style={styles.langPill}>
          <Text style={styles.langText}>{displayLang}</Text>
        </View>

        <Pressable
          onPress={handleCopyCode}
          hitSlop={8}
          accessibilityLabel="Copy code to clipboard"
          style={({ pressed }) => [
            styles.copyBtn,
            pressed && { opacity: 0.75 },
          ]}>
          <Icon
            name={copied ? 'check' : 'content-copy'}
            size={13}
            color={copied ? '#10B981' : '#94A3B8'}
          />
          <Text
            style={[
              styles.copyText,
              { color: copied ? '#10B981' : '#94A3B8' },
            ]}>
            {copied ? 'Copied!' : 'Copy code'}
          </Text>
        </Pressable>
      </View>

      {/* Code Text Content */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={true}
        nestedScrollEnabled={true}
        style={styles.codeScroll}
        contentContainerStyle={styles.codeContent}>
        <Text selectable style={styles.codeText}>
          {code}
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: radius.md,
    marginVertical: spacing.sm,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  langPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  langText: {
    fontFamily: fontFamily.mono,
    fontSize: 11,
    color: '#94A3B8',
    letterSpacing: 0.5,
    textTransform: 'lowercase',
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  copyText: {
    fontFamily: fontFamily.medium,
    fontSize: 11.5,
    marginLeft: 5,
  },
  codeScroll: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  codeContent: {
    minWidth: '100%',
  },
  codeText: {
    fontFamily: fontFamily.mono,
    fontSize: 13.5,
    lineHeight: 20.5,
    color: '#E2E8F0',
    includeFontPadding: false,
  },
});
