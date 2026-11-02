import React from 'react';
import { Markdown } from '../Markdown';

interface MarkdownRendererProps {
  content: string;
  streaming?: boolean;
  baseColor?: string;
  onCitationPress?: (index: string) => void;
}

/**
 * Reusable MarkdownRenderer component for LocalMind Chat.
 * Renders full Markdown specification:
 * - H1 - H4 headings
 * - Bold, italic, strikethrough
 * - Syntax code blocks with copy-code buttons
 * - Tables with horizontal scrolling and zebra striping
 * - Bullet and numbered lists with clean indentation
 * - Callout blockquotes
 * - Citations and hyperlinks
 * - LaTeX math expressions cleaned to readable Unicode
 * - Real-time blinking typewriter cursor during streaming
 */
export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  streaming = false,
  baseColor,
  onCitationPress,
}) => {
  return (
    <Markdown
      content={content}
      streaming={streaming}
      baseColor={baseColor}
      onCitationPress={onCitationPress}
    />
  );
};
