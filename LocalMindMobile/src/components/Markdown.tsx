/**
 * Markdown renderer for LocalMind AI.
 * Renders:
 * - Crisp typography hierarchy (H1-H4)
 * - Beautiful Markdown tables with horizontal scroll & alternating row fills
 * - Fenced code blocks with language badge & 1-tap copy button
 * - Citation reference pills ([1], [2])
 * - Blockquotes with accent border
 * - Pulsing streaming cursor
 */
import React, { useMemo, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { parseMarkdown, type Block, type InlineNode } from '../utils/markdown';
import { useTheme } from '../theme/useTheme';
import { fontFamily } from '../theme/typography';
import { radius, spacing } from '../theme/spacing';
import { Icon } from './Icon';
import { showToast } from '../services/notificationService';
import { BlinkingCursor } from './BlinkingCursor';

interface InlineRendererProps {
  nodes: InlineNode[];
  baseColor?: string;
  onCitationPress?: (index: string) => void;
}

const InlineRenderer: React.FC<InlineRendererProps> = ({ nodes, baseColor, onCitationPress }) => {
  const theme = useTheme();
  const textColor = baseColor ?? theme.colors.textPrimary;

  return (
    <>
      {nodes.map((node, i) => {
        switch (node.type) {
          case 'text':
            return (
              <Text key={i} style={{ color: textColor, includeFontPadding: false }}>
                {node.text}
              </Text>
            );
          case 'bold':
            return (
              <Text key={i} style={[styles.boldText, { color: textColor }]}>
                <InlineRenderer nodes={node.children} baseColor={textColor} onCitationPress={onCitationPress} />
              </Text>
            );
          case 'italic':
            return (
              <Text key={i} style={[styles.italicText, { color: textColor }]}>
                <InlineRenderer nodes={node.children} baseColor={textColor} onCitationPress={onCitationPress} />
              </Text>
            );
          case 'code':
            return (
              <Text
                key={i}
                style={[
                  styles.inlineCode,
                  {
                    backgroundColor: baseColor ? 'rgba(255, 255, 255, 0.2)' : theme.colors.surfaceContainerHigh,
                    color: baseColor ?? theme.colors.primary,
                  },
                ]}>
                {node.text}
              </Text>
            );
          case 'link':
            return (
              <Text
                key={i}
                style={[styles.linkText, { color: baseColor ?? theme.colors.primary }]}
                onPress={() => Linking.openURL(node.href).catch(() => undefined)}>
                {node.text}
              </Text>
            );
          case 'citation':
            return (
              <Text
                key={i}
                onPress={() => onCitationPress?.(node.text)}
                style={[
                  styles.citationText,
                  {
                    backgroundColor: theme.colors.primaryContainer,
                    color: theme.colors.primary,
                  },
                ]}>
                {`[${node.text}]`}
              </Text>
            );
        }
      })}
    </>
  );
};

interface HeaderProps {
  block: Extract<Block, { type: 'h1' | 'h2' | 'h3' | 'h4' }>;
  baseColor?: string;
  isLastAndStreaming?: boolean;
}

const Header: React.FC<HeaderProps> = ({ block, baseColor, isLastAndStreaming }) => {
  const theme = useTheme();
  const textColor = baseColor ?? theme.colors.textPrimary;
  const cursorColor = theme.dark ? '#FFFFFF' : '#000000';

  const headerConfig = {
    h1: {
      fontSize: 23,
      lineHeight: 31,
      letterSpacing: -0.2,
      marginTop: 18,
      marginBottom: 8,
    },
    h2: {
      fontSize: 20,
      lineHeight: 28,
      letterSpacing: -0.1,
      marginTop: 16,
      marginBottom: 6,
    },
    h3: {
      fontSize: 18,
      lineHeight: 26,
      letterSpacing: 0,
      marginTop: 14,
      marginBottom: 5,
    },
    h4: {
      fontSize: 16.5,
      lineHeight: 24,
      letterSpacing: 0,
      marginTop: 12,
      marginBottom: 4,
    },
  }[block.type];

  return (
    <View style={{ marginTop: headerConfig.marginTop, marginBottom: headerConfig.marginBottom }}>
      <Text
        style={[
          styles.heading,
          {
            fontSize: headerConfig.fontSize,
            lineHeight: headerConfig.lineHeight,
            letterSpacing: headerConfig.letterSpacing,
            color: textColor,
          },
        ]}>
        <InlineRenderer nodes={block.children} baseColor={textColor} />
        {isLastAndStreaming && <BlinkingCursor color={cursorColor} size={headerConfig.fontSize} />}
      </Text>
    </View>
  );
};

interface CodeBlockProps {
  code: string;
  language?: string;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ code, language }) => {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    try {
      await Clipboard.setString(code);
      setCopied(true);
      showToast('Code copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch { }
  };

  return (
    <View style={[styles.codeBlockWrapper, { backgroundColor: theme.colors.codeBg, borderColor: theme.dark ? '#293144' : theme.colors.outlineVariant }]}>
      <View style={[styles.codeHeader, { backgroundColor: theme.dark ? '#161A24' : 'rgba(0,0,0,0.3)' }]}>
        <Text style={[styles.codeLangText, { color: theme.colors.codeFg }]}>
          {language?.toLowerCase() || 'code'}
        </Text>
        <Pressable onPress={handleCopyCode} hitSlop={6} style={styles.copyCodeBtn}>
          <Icon name={copied ? 'check' : 'content-copy'} size={14} color={copied ? '#10B981' : theme.colors.codeFg} />
          <Text style={[styles.copyCodeText, { color: copied ? '#10B981' : theme.colors.codeFg, marginLeft: 4 }]}>
            {copied ? 'Copied!' : 'Copy code'}
          </Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.codeScroll}>
        <Text selectable style={[styles.codeText, { color: theme.colors.codeFg }]}>{code}</Text>
      </ScrollView>
    </View>
  );
};

interface TableProps {
  headers: InlineNode[][];
  rows: InlineNode[][][];
  baseColor?: string;
}

const MarkdownTable: React.FC<TableProps> = ({ headers, rows, baseColor }) => {
  const theme = useTheme();
  const textColor = baseColor ?? theme.colors.textPrimary;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={true}
      nestedScrollEnabled={true}
      style={styles.tableScroll}>
      <View style={[styles.tableContainer, { borderColor: theme.dark ? '#293144' : theme.colors.divider, backgroundColor: theme.dark ? '#131620' : '#FFFFFF' }]}>
        {/* Table Header Row */}
        <View style={[styles.tableHeaderRow, { backgroundColor: theme.dark ? '#1A1F2C' : theme.colors.surfaceContainerHigh }]}>
          {headers.map((col, idx) => (
            <View key={idx} style={[styles.tableHeaderCell, { borderColor: theme.dark ? '#293144' : theme.colors.divider }]}>
              <Text style={[styles.tableHeaderText, { color: textColor }]}>
                <InlineRenderer nodes={col} baseColor={textColor} />
              </Text>
            </View>
          ))}
        </View>

        {/* Table Data Rows */}
        {rows.map((row, rIdx) => (
          <View
            key={rIdx}
            style={[
              styles.tableRow,
              rIdx % 2 === 1 && { backgroundColor: theme.dark ? '#171B26' : theme.colors.surfaceContainer },
            ]}>
            {row.map((cell, cIdx) => (
              <View key={cIdx} style={[styles.tableCell, { borderColor: theme.dark ? '#293144' : theme.colors.divider }]}>
                <Text style={[styles.tableCellText, { color: textColor }]}>
                  <InlineRenderer nodes={cell} baseColor={textColor} />
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

interface MarkdownProps {
  content: string;
  streaming?: boolean;
  baseColor?: string;
  onCitationPress?: (index: string) => void;
}

const MarkdownComponent: React.FC<MarkdownProps> = ({
  content,
  streaming = false,
  baseColor,
  onCitationPress,
}) => {
  const theme = useTheme();
  const textColor = baseColor ?? theme.colors.textPrimary;
  const cursorColor = theme.dark ? '#FFFFFF' : '#000000';

  // Real-time markdown parsing: parses structured blocks consistently
  // during streaming and on completion with zero layout shifts or sudden jumps.
  const blocks = useMemo(() => {
    if (!content) return [];
    return parseMarkdown(content).filter(block => {
      if (block.type === 'quote') {
        const firstNode = block.children[0];
        if (firstNode?.type === 'bold') {
          const boldText = firstNode.children.map(c => ('text' in c ? c.text : '')).join('');
          if (/key\s*takeaways?/i.test(boldText)) return false;
        }
        if (firstNode?.type === 'text' && /key\s*takeaways?/i.test(firstNode.text)) {
          return false;
        }
      }
      return true;
    });
  }, [content]);

  // If streaming and no blocks yet, render clean standalone blinking caret
  if (streaming && (!content || blocks.length === 0)) {
    return (
      <View style={styles.container}>
        <BlinkingCursor color={cursorColor} standalone size={15} />
      </View>
    );
  }

  if (blocks.length === 0) {
    return content ? (
      <View style={styles.container}>
        <Text style={[styles.paragraph, { color: textColor }]}>
          {content}
          {streaming && <BlinkingCursor color={cursorColor} size={15} />}
        </Text>
      </View>
    ) : null;
  }

  return (
    <View style={styles.container}>
      {blocks.map((block, i) => {
        const isLast = i === blocks.length - 1;
        const isLastAndStreaming = streaming && isLast;

        switch (block.type) {
          case 'h1':
          case 'h2':
          case 'h3':
          case 'h4':
            return (
              <Header
                key={i}
                block={block}
                baseColor={textColor}
                isLastAndStreaming={isLastAndStreaming}
              />
            );
          case 'paragraph':
            return (
              <Text key={i} style={[styles.paragraph, { color: textColor }, isLast && { marginBottom: 0 }]}>
                <InlineRenderer nodes={block.children} baseColor={textColor} onCitationPress={onCitationPress} />
                {isLastAndStreaming && <BlinkingCursor color={cursorColor} size={15} />}
              </Text>
            );
          case 'code':
            return (
              <React.Fragment key={i}>
                <CodeBlock code={block.text} language={block.language} />
                {isLastAndStreaming && (
                  <View style={styles.trailingCursorWrapper}>
                    <BlinkingCursor color={cursorColor} standalone size={15} />
                  </View>
                )}
              </React.Fragment>
            );
          case 'table':
            return (
              <React.Fragment key={i}>
                <MarkdownTable headers={block.headers} rows={block.rows} baseColor={textColor} />
                {isLastAndStreaming && (
                  <View style={styles.trailingCursorWrapper}>
                    <BlinkingCursor color={cursorColor} standalone size={15} />
                  </View>
                )}
              </React.Fragment>
            );
          case 'bullet':
            return (
              <View key={i} style={[styles.listRow, isLast && { marginBottom: 0 }]}>
                <Text style={[styles.bullet, { color: baseColor ?? theme.colors.primary }]}>•</Text>
                <Text style={[styles.paragraph, styles.listText, { color: textColor }, isLast && { marginBottom: 0 }]}>
                  <InlineRenderer nodes={block.children} baseColor={textColor} onCitationPress={onCitationPress} />
                  {isLastAndStreaming && <BlinkingCursor color={cursorColor} size={15} />}
                </Text>
              </View>
            );
          case 'numbered':
            return (
              <View key={i} style={[styles.listRow, isLast && { marginBottom: 0 }]}>
                <Text style={[styles.bullet, styles.numberedBullet, { color: baseColor ?? theme.colors.primary }]}>
                  {block.index}.
                </Text>
                <Text style={[styles.paragraph, styles.listText, { color: textColor }, isLast && { marginBottom: 0 }]}>
                  <InlineRenderer nodes={block.children} baseColor={textColor} onCitationPress={onCitationPress} />
                  {isLastAndStreaming && <BlinkingCursor color={cursorColor} size={15} />}
                </Text>
              </View>
            );
          case 'quote':
            return (
              <View
                key={i}
                style={[
                  styles.quote,
                  {
                    borderLeftColor: theme.colors.primary,
                    backgroundColor: theme.colors.surfaceContainerHigh || 'rgba(99, 102, 241, 0.08)',
                  },
                ]}>
                <Text style={[styles.paragraph, styles.quoteText, { color: theme.colors.textPrimary }]}>
                  <InlineRenderer nodes={block.children} baseColor={theme.colors.textPrimary} onCitationPress={onCitationPress} />
                  {isLastAndStreaming && <BlinkingCursor color={cursorColor} size={15} />}
                </Text>
              </View>
            );
          case 'rule':
            return (
              <View key={i} style={styles.ruleWrapper}>
                <View
                  style={[
                    styles.rule,
                    {
                      backgroundColor: theme.colors.divider || theme.colors.outlineVariant || 'rgba(150, 150, 150, 0.3)',
                    },
                  ]}
                />
                {isLastAndStreaming && (
                  <View style={styles.trailingCursorWrapper}>
                    <BlinkingCursor color={cursorColor} standalone size={15} />
                  </View>
                )}
              </View>
            );
        }
      })}
    </View>
  );
};

export const Markdown = React.memo(MarkdownComponent);

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  paragraph: {
    fontFamily: fontFamily.regular,
    fontSize: 15.5,
    lineHeight: 25,
    letterSpacing: 0.1,
    includeFontPadding: false,
    marginBottom: 10,
  },
  boldText: {
    fontFamily: fontFamily.bold,
    fontWeight: Platform.OS === 'android' ? undefined : '700',
    includeFontPadding: false,
  },
  italicText: {
    fontStyle: 'italic',
    includeFontPadding: false,
  },
  linkText: {
    textDecorationLine: 'underline',
    includeFontPadding: false,
  },
  heading: {
    fontFamily: fontFamily.bold,
    fontWeight: Platform.OS === 'android' ? undefined : '700',
    includeFontPadding: false,
  },
  inlineCode: {
    fontFamily: fontFamily.mono,
    fontSize: 14.5,
    includeFontPadding: false,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  citationPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    marginHorizontal: 2,
    alignSelf: 'center',
  },
  citationText: {
    fontSize: 11,
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    marginHorizontal: 2,
    includeFontPadding: false,
  },

  codeBlockWrapper: {
    borderRadius: radius.md,
    marginVertical: spacing.sm,
    borderWidth: 1,
    overflow: 'hidden',
  },
  codeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  codeLangText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    includeFontPadding: false,
  },
  copyCodeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 2,
  },
  copyCodeText: {
    fontFamily: fontFamily.medium,
    fontSize: 11,
    marginLeft: 4,
    includeFontPadding: false,
  },
  codeScroll: {
    padding: spacing.md,
  },
  codeText: {
    fontFamily: fontFamily.mono,
    fontSize: 14,
    lineHeight: 22,
    includeFontPadding: false,
  },

  listRow: {
    flexDirection: 'row',
    marginBottom: 6,
    alignItems: 'flex-start',
  },
  bullet: {
    fontSize: 16.5,
    lineHeight: 26,
    marginRight: 8,
    includeFontPadding: false,
  },
  numberedBullet: {
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    fontSize: 15.5,
    lineHeight: 26,
    minWidth: 22,
    marginRight: 6,
    includeFontPadding: false,
  },
  listText: {
    flex: 1,
    marginBottom: 0,
    lineHeight: 26,
  },

  quote: {
    borderLeftWidth: 3.5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.xs,
    borderTopRightRadius: radius.sm,
    borderBottomRightRadius: radius.sm,
    marginVertical: spacing.sm,
  },
  quoteText: {
    fontFamily: fontFamily.regular,
    fontStyle: 'italic',
    lineHeight: 22,
    fontSize: 14.5,
    includeFontPadding: false,
    marginBottom: 0,
  },
  ruleWrapper: {
    width: '100%',
    paddingVertical: spacing.xs,
  },
  rule: {
    height: 1.5,
    width: '100%',
    borderRadius: 1,
    marginVertical: spacing.sm,
  },
  trailingCursorWrapper: {
    marginTop: 4,
    marginBottom: 8,
  },

  tableScroll: {
    marginVertical: spacing.sm,
  },
  tableContainer: {
    borderWidth: 1,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
  },
  tableHeaderCell: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRightWidth: 1,
    minWidth: 110,
    maxWidth: 260,
    justifyContent: 'center',
  },
  tableHeaderText: {
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    fontSize: 13,
    lineHeight: 18,
    includeFontPadding: false,
  },
  tableRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  tableCell: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRightWidth: 1,
    minWidth: 110,
    maxWidth: 260,
    justifyContent: 'center',
  },
  tableCellText: {
    fontFamily: fontFamily.regular,
    fontSize: 13,
    lineHeight: 19,
    includeFontPadding: false,
  },
});
