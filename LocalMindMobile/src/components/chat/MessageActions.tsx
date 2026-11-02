import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Share, StyleSheet, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { Icon } from '../Icon';
import { AppText } from '../AppText';
import { useTheme } from '../../theme/useTheme';
import { radius } from '../../theme/spacing';
import { speakText, stopSpeaking } from '../../services/tts';
import { useTts } from '../../hooks/useTts';
import { useToast } from '../../context/ToastContext';
import { hapticFeedback } from '../../services/hapticService';

interface MessageActionsProps {
  messageId: string;
  text: string;
  onRetry?: () => void;
  onDelete?: () => void;
}

/**
 * Animated 3-bar Audio Equalizer for speaking state running on native driver.
 */
const AudioEqualizer: React.FC<{ color: string }> = ({ color }) => {
  const bar1 = useRef(new Animated.Value(0.35)).current;
  const bar2 = useRef(new Animated.Value(0.85)).current;
  const bar3 = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const loop1 = Animated.loop(
      Animated.sequence([
        Animated.timing(bar1, { toValue: 1.0, duration: 260, useNativeDriver: true }),
        Animated.timing(bar1, { toValue: 0.3, duration: 260, useNativeDriver: true }),
      ]),
    );
    const loop2 = Animated.loop(
      Animated.sequence([
        Animated.timing(bar2, { toValue: 0.35, duration: 320, useNativeDriver: true }),
        Animated.timing(bar2, { toValue: 1.0, duration: 320, useNativeDriver: true }),
      ]),
    );
    const loop3 = Animated.loop(
      Animated.sequence([
        Animated.timing(bar3, { toValue: 1.0, duration: 290, useNativeDriver: true }),
        Animated.timing(bar3, { toValue: 0.35, duration: 290, useNativeDriver: true }),
      ]),
    );

    loop1.start();
    loop2.start();
    loop3.start();

    return () => {
      loop1.stop();
      loop2.stop();
      loop3.stop();
    };
  }, [bar1, bar2, bar3]);

  return (
    <View style={styles.equalizerRow}>
      <Animated.View style={[styles.eqBar, { transform: [{ scaleY: bar1 }], backgroundColor: color }]} />
      <Animated.View style={[styles.eqBar, { transform: [{ scaleY: bar2 }], backgroundColor: color }]} />
      <Animated.View style={[styles.eqBar, { transform: [{ scaleY: bar3 }], backgroundColor: color }]} />
    </View>
  );
};

/**
 * ChatGPT-Style Action Toolbar below completed assistant responses.
 * Provides 1-tap actions:
 * - Copy response with instant checkmark
 * - Read aloud (TTS) with audio equalizer
 * - Regenerate response
 * - Thumbs up & Thumbs down rating
 * - Native Share sheet
 */
export const MessageActions: React.FC<MessageActionsProps> = ({
  messageId,
  text,
  onRetry,
}) => {
  const theme = useTheme();
  const { colors } = theme;
  const toast = useToast();
  const tts = useTts();

  const isSpeakingThis = tts.isSpeaking && tts.speakingMessageId === (messageId || 'active');
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);

  const handleCopy = async () => {
    try {
      await Clipboard.setString(text);
      setCopied(true);
      hapticFeedback.lightTick();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy');
    }
  };

  const handleToggleSpeak = () => {
    hapticFeedback.lightTick();
    if (isSpeakingThis) {
      stopSpeaking().catch(() => {});
    } else {
      speakText(text, messageId).catch(() => {});
    }
  };

  const handleFeedback = (type: 'up' | 'down') => {
    hapticFeedback.lightTick();
    setFeedback(prev => (prev === type ? null : type));
  };

  const handleShare = async () => {
    try {
      hapticFeedback.lightTick();
      await Share.share({ message: text });
    } catch {}
  };

  return (
    <View style={styles.actionRow}>
      {/* 1. Copy Entire Response */}
      <Pressable
        onPress={handleCopy}
        hitSlop={8}
        accessibilityLabel="Copy response"
        style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}>
        <Icon
          name={copied ? 'check' : 'content-copy'}
          size={15}
          color={copied ? '#10B981' : colors.textTertiary}
        />
      </Pressable>

      {/* 2. Read Aloud / TTS with Equalizer */}
      <Pressable
        onPress={handleToggleSpeak}
        hitSlop={8}
        accessibilityLabel={isSpeakingThis ? 'Stop speaking' : 'Read aloud'}
        style={({ pressed }) => [
          styles.actionBtn,
          isSpeakingThis && {
            backgroundColor: colors.primaryContainer,
            borderRadius: radius.full,
            paddingHorizontal: 7,
          },
          pressed && { opacity: 0.7 },
        ]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {isSpeakingThis ? (
            <>
              <AudioEqualizer color={colors.primary} />
              <AppText size={11} weight="bold" color={colors.primary} style={{ marginLeft: 4 }}>
                Listening
              </AppText>
            </>
          ) : (
            <Icon name="volume-high" size={16} color={colors.textTertiary} />
          )}
        </View>
      </Pressable>

      {/* 3. Regenerate Response */}
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          hitSlop={8}
          accessibilityLabel="Regenerate response"
          style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}>
          <Icon name="reload" size={15} color={colors.textTertiary} />
        </Pressable>
      ) : null}

      {/* 4. Thumbs Up */}
      <Pressable
        onPress={() => handleFeedback('up')}
        hitSlop={8}
        accessibilityLabel="Helpful response"
        style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}>
        <Icon
          name={feedback === 'up' ? 'thumb-up' : 'thumb-up-outline'}
          size={15}
          color={feedback === 'up' ? '#10B981' : colors.textTertiary}
        />
      </Pressable>

      {/* 5. Thumbs Down */}
      <Pressable
        onPress={() => handleFeedback('down')}
        hitSlop={8}
        accessibilityLabel="Not helpful response"
        style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}>
        <Icon
          name={feedback === 'down' ? 'thumb-down' : 'thumb-down-outline'}
          size={15}
          color={feedback === 'down' ? '#EF4444' : colors.textTertiary}
        />
      </Pressable>

      {/* 6. Native Share */}
      <Pressable
        onPress={handleShare}
        hitSlop={8}
        accessibilityLabel="Share response"
        style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}>
        <Icon name="share-variant" size={15} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
    paddingTop: 4,
  },
  actionBtn: {
    padding: 4,
    borderRadius: radius.xs,
  },
  equalizerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 12,
    gap: 2,
  },
  eqBar: {
    width: 2.2,
    height: 12,
    borderRadius: 1.5,
  },
});
