/**
 * Smooth Word-by-Word Text Highlighter for TTS speech playback.
 * Dynamically highlights the word currently being read with a glowing pill and smooth animation.
 */
import React, {useMemo} from 'react';
import {StyleSheet, Text} from 'react-native';
import {useTheme} from '../theme/useTheme';
import {radius, spacing} from '../theme/spacing';
import {tokenizeWords} from '../services/tts';

interface TtsHighlightTextProps {
  text: string;
  isSpeaking: boolean;
  currentWordIndex: number;
  baseColor?: string;
  fontSize?: number;
  lineHeight?: number;
}

export const TtsHighlightText: React.FC<TtsHighlightTextProps> = ({
  text,
  isSpeaking,
  currentWordIndex,
  baseColor,
  fontSize = 15,
  lineHeight = 23,
}) => {
  const theme = useTheme();
  const textColor = baseColor ?? theme.colors.textPrimary;

  const words = useMemo(() => {
    return tokenizeWords(text);
  }, [text]);

  if (!isSpeaking || currentWordIndex < 0 || words.length === 0) {
    return (
      <Text style={[styles.normalText, {color: textColor, fontSize, lineHeight}]}>
        {text}
      </Text>
    );
  }

  return (
    <Text style={[styles.containerText, {fontSize, lineHeight}]}>
      {words.map((w, idx) => {
        const isCurrent = idx === currentWordIndex;
        const isPast = idx < currentWordIndex;

        if (isCurrent) {
          return (
            <Text key={idx}>
              <Text
                style={[
                  styles.activeWord,
                  {
                    backgroundColor: theme.colors.primaryContainer,
                    color: theme.colors.primary,
                    fontWeight: '700',
                  },
                ]}>
                {` ${w.word} `}
              </Text>
              {' '}
            </Text>
          );
        }

        return (
          <Text
            key={idx}
            style={[
              styles.word,
              {
                color: isPast ? textColor : textColor,
                opacity: isPast ? 0.95 : 0.75,
              },
            ]}>
            {w.word}{' '}
          </Text>
        );
      })}
    </Text>
  );
};

const styles = StyleSheet.create({
  normalText: {
    marginBottom: spacing.xs,
  },
  containerText: {
    flexWrap: 'wrap',
    marginBottom: spacing.xs,
  },
  word: {
    fontSize: 15,
  },
  activeWord: {
    fontSize: 15.5,
    borderRadius: radius.sm,
    paddingHorizontal: 4,
    paddingVertical: 1,
    overflow: 'hidden',
  },
});
