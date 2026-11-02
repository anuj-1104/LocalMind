/**
 * Production-grade Markdown parser for NotebookLM-style assistant responses.
 * Supports:
 * - Headings (H1 to H4) with hierarchy
 * - Rich Inline formatting (Bold, Italic, Inline Code, Hyperlinks, Citations [1], [2])
 * - Markdown Tables (| Header | ... | with row borders)
 * - Fenced Code Blocks with language tags
 * - Bullet and Numbered Lists with indentation
 * - Callout Blockquotes
 * - Horizontal Dividers
 */

export type InlineNode =
  | {type: 'text'; text: string}
  | {type: 'bold'; children: InlineNode[]}
  | {type: 'italic'; children: InlineNode[]}
  | {type: 'code'; text: string}
  | {type: 'link'; text: string; href: string}
  | {type: 'citation'; text: string};

export type Block =
  | {type: 'h1' | 'h2' | 'h3' | 'h4'; children: InlineNode[]}
  | {type: 'paragraph'; children: InlineNode[]}
  | {type: 'code'; language?: string; text: string}
  | {type: 'bullet'; children: InlineNode[]}
  | {type: 'numbered'; index: number; children: InlineNode[]}
  | {type: 'quote'; children: InlineNode[]}
  | {type: 'table'; headers: InlineNode[][]; rows: InlineNode[][][]}
  | {type: 'rule'};

const LINK_RE = /\[([^\]]+)\]\(([^)]+)\)/g;
const CITATION_RE = /\[(\d+)\]/g;
const BOLD_STAR_RE = /\*\*([^*\n]+?)\*\*/g;
const BOLD_UNDERSCORE_RE = /(?:^|(?<=[^a-zA-Z0-9]))__([^_\n\s](?:[^_\n]*?[^_\n\s])?)__(?=[^a-zA-Z0-9]|$)/g;
const ITALIC_STAR_RE = /\*([^*\n]+?)\*/g;
const ITALIC_UNDERSCORE_RE = /(?:^|(?<=[^a-zA-Z0-9]))_([^_\n\s](?:[^_\n]*?[^_\n\s])?)_(?=[^a-zA-Z0-9]|$)/g;

function escapeInline(text: string): InlineNode[] {
  return [{type: 'text', text}];
}

/** Parse inline markdown elements into a tree of InlineNode items. */
export function parseInline(input: string): InlineNode[] {
  if (!input) return [];
  let text = input;
  const nodes: InlineNode[] = [];

  // 1. Code spans first (isolate so inner chars aren't misinterpreted)
  const codeParts: string[] = [];
  text = text.replace(/`([^`]+)`/g, (_, code) => {
    codeParts.push(code);
    return `\u0000${codeParts.length - 1}\u0000`;
  });

  // 2. Hyperlinks
  const linkParts: Array<{text: string; href: string}> = [];
  text = text.replace(LINK_RE, (_, t, href) => {
    linkParts.push({text: t, href});
    return `\u0001${linkParts.length - 1}\u0001`;
  });

  // 3. NotebookLM Citation Badges: [1], [2], etc.
  const citationParts: string[] = [];
  text = text.replace(CITATION_RE, (_, num) => {
    citationParts.push(num);
    return `\u0004${citationParts.length - 1}\u0004`;
  });

  // 4. Bold (stars first, then underscores with boundary checks)
  const boldParts: string[] = [];
  text = text.replace(BOLD_STAR_RE, (_, inner) => {
    boldParts.push(inner);
    return `\u0002${boldParts.length - 1}\u0002`;
  });
  text = text.replace(BOLD_UNDERSCORE_RE, (_, inner) => {
    boldParts.push(inner);
    return `\u0002${boldParts.length - 1}\u0002`;
  });

  // 5. Italic (stars first, then underscores with boundary checks)
  const italicParts: string[] = [];
  text = text.replace(ITALIC_STAR_RE, (_, inner) => {
    italicParts.push(inner);
    return `\u0003${italicParts.length - 1}\u0003`;
  });
  text = text.replace(ITALIC_UNDERSCORE_RE, (_, inner) => {
    italicParts.push(inner);
    return `\u0003${italicParts.length - 1}\u0003`;
  });

  // Walk the token stream
  const tokenRe = /\u0000(\d+)\u0000|\u0001(\d+)\u0001|\u0002(\d+)\u0002|\u0003(\d+)\u0003|\u0004(\d+)\u0004/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) nodes.push(...escapeInline(text.slice(last, m.index)));
    if (m[1] !== undefined) {
      nodes.push({type: 'code', text: codeParts[Number(m[1])]});
    } else if (m[2] !== undefined) {
      const {text: t, href} = linkParts[Number(m[2])];
      nodes.push({type: 'link', text: t, href});
    } else if (m[3] !== undefined) {
      nodes.push({type: 'bold', children: parseInline(boldParts[Number(m[3])])});
    } else if (m[4] !== undefined) {
      nodes.push({type: 'italic', children: parseInline(italicParts[Number(m[4])])});
    } else if (m[5] !== undefined) {
      nodes.push({type: 'citation', text: citationParts[Number(m[5])]});
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) nodes.push(...escapeInline(text.slice(last)));

  return nodes;
}

/** Check if a line is a markdown table row */
function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return false;
  return trimmed.endsWith('|') || trimmed.split('|').length >= 2;
}

/** Check if a line is a markdown table separator (e.g. |---|---|) */
function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return false;
  let inner = trimmed.slice(1);
  if (inner.endsWith('|')) inner = inner.slice(0, -1);
  return /^(\s*:?-+:?\s*\|)*\s*:?-+:?\s*$/.test(inner) && inner.includes('-');
}

/** Split a table row string into individual cells with escaped pipe support */
function parseRowCells(line: string): string[] {
  const trimmed = line.trim();
  let inner = trimmed.startsWith('|') ? trimmed.slice(1) : trimmed;
  if (inner.endsWith('|')) inner = inner.slice(0, -1);
  return inner
    .split(/(?<!\\)\|/)
    .map(c => c.replace(/\\\|/g, '|').trim());
}

/**
 * Normalizes LaTeX math syntax into clean, human-readable Unicode expressions.
 * Converts block equations \[ ... \] and $$ ... $$, inline \( ... \) and $ ... $,
 * and replaces LaTeX commands (\times, \cdot, \leq, \frac, etc.) with clean symbols.
 */
export function cleanLatexMath(text: string): string {
  if (!text) return '';
  let s = text;

  // 1. Convert display math blocks \[ ... \] and $$ ... $$ into clean standalone lines
  s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_, math) => {
    return `\n${math.trim()}\n`;
  });
  s = s.replace(/\$\$([\s\S]*?)\$\$/g, (_, math) => {
    return `\n${math.trim()}\n`;
  });

  // 2. Convert inline math \( ... \)
  s = s.replace(/\\\(([\s\S]*?)\\\)/g, (_, math) => math.trim());

  // 3. Clean common LaTeX commands and fractions
  s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1 / $2)');
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  s = s.replace(/\\(?:text|mathbf|mathrm|mathit|textbf)\{([^{}]+)\}/g, '$1');
  s = s.replace(/\\left[\(\[\{]/g, m => m.slice(-1));
  s = s.replace(/\\right[\)\]\}]/g, m => m.slice(-1));

  // Common math operators and relations
  s = s.replace(/\\times(?=[^a-zA-Z]|$)/g, '×');
  s = s.replace(/\\cdot(?=[^a-zA-Z]|$)/g, '·');
  s = s.replace(/\\(?:leq|le)(?=[^a-zA-Z]|$)/g, '≤');
  s = s.replace(/\\(?:geq|ge)(?=[^a-zA-Z]|$)/g, '≥');
  s = s.replace(/\\(?:neq|ne)(?=[^a-zA-Z]|$)/g, '≠');
  s = s.replace(/\\pm(?=[^a-zA-Z]|$)/g, '±');
  s = s.replace(/\\approx(?=[^a-zA-Z]|$)/g, '≈');
  s = s.replace(/\\(?:rightarrow|to)(?=[^a-zA-Z]|$)/g, '→');
  s = s.replace(/\\Rightarrow(?=[^a-zA-Z]|$)/g, '⇒');
  s = s.replace(/\\leftarrow(?=[^a-zA-Z]|$)/g, '←');
  s = s.replace(/\\sum(?=[^a-zA-Z]|$)/g, '∑');
  s = s.replace(/\\infty(?=[^a-zA-Z]|$)/g, '∞');
  s = s.replace(/\\partial(?=[^a-zA-Z]|$)/g, '∂');

  // Relational & set operators
  s = s.replace(/\\in(?=[^a-zA-Z]|$)/g, '∈');
  s = s.replace(/\\notin(?=[^a-zA-Z]|$)/g, '∉');
  s = s.replace(/\\subset(?=[^a-zA-Z]|$)/g, '⊂');
  s = s.replace(/\\subseteq(?=[^a-zA-Z]|$)/g, '⊆');
  s = s.replace(/\\cup(?=[^a-zA-Z]|$)/g, '∪');
  s = s.replace(/\\cap(?=[^a-zA-Z]|$)/g, '∩');
  s = s.replace(/\\forall(?=[^a-zA-Z]|$)/g, '∀');
  s = s.replace(/\\exists(?=[^a-zA-Z]|$)/g, '∃');

  // Calculus & advanced math
  s = s.replace(/\\int(?=[^a-zA-Z]|$)/g, '∫');
  s = s.replace(/\\prod(?=[^a-zA-Z]|$)/g, '∏');
  s = s.replace(/\\nabla(?=[^a-zA-Z]|$)/g, '∇');
  s = s.replace(/\\div(?=[^a-zA-Z]|$)/g, '÷');
  s = s.replace(/\\(?:circ|deg)(?=[^a-zA-Z]|$)/g, '°');

  // Greek letters
  s = s.replace(/\\alpha(?=[^a-zA-Z]|$)/g, 'α');
  s = s.replace(/\\beta(?=[^a-zA-Z]|$)/g, 'β');
  s = s.replace(/\\theta(?=[^a-zA-Z]|$)/g, 'θ');
  s = s.replace(/\\lambda(?=[^a-zA-Z]|$)/g, 'λ');
  s = s.replace(/\\sigma(?=[^a-zA-Z]|$)/g, 'σ');
  s = s.replace(/\\pi(?=[^a-zA-Z]|$)/g, 'π');
  s = s.replace(/\\Delta(?=[^a-zA-Z]|$)/g, 'Δ');
  s = s.replace(/\\gamma(?=[^a-zA-Z]|$)/g, 'γ');
  s = s.replace(/\\epsilon(?=[^a-zA-Z]|$)/g, 'ε');
  s = s.replace(/\\mu(?=[^a-zA-Z]|$)/g, 'μ');
  s = s.replace(/\\omega(?=[^a-zA-Z]|$)/g, 'ω');
  s = s.replace(/\\Omega(?=[^a-zA-Z]|$)/g, 'Ω');
  s = s.replace(/\\phi(?=[^a-zA-Z]|$)/g, 'φ');
  s = s.replace(/\\rho(?=[^a-zA-Z]|$)/g, 'ρ');
  s = s.replace(/\\tau(?=[^a-zA-Z]|$)/g, 'τ');
  s = s.replace(/\\zeta(?=[^a-zA-Z]|$)/g, 'ζ');
  s = s.replace(/\\eta(?=[^a-zA-Z]|$)/g, 'η');

  // Clean superscripts & exponents
  s = s.replace(/\^2\b/g, '²');
  s = s.replace(/\^3\b/g, '³');
  s = s.replace(/\^0\b/g, '⁰');
  s = s.replace(/\^1\b/g, '¹');

  // Clean stranded or dangling math delimiters
  s = s.replace(/^\s*\\\[\s*$/gm, '');
  s = s.replace(/^\s*\\\]\s*$/gm, '');
  s = s.replace(/\\\[/g, '');
  s = s.replace(/\\\]/g, '');
  s = s.replace(/\\\(/g, '');
  s = s.replace(/\\\)/g, '');

  return s;
}

/**
 * Strips any "Key Takeaway" or "Key Takeaways" blockquotes, callouts, or paragraphs
 * so they are never displayed in the chat view.
 */
export function stripKeyTakeaways(text: string): string {
  if (!text) return '';
  // Remove blockquotes starting with > (optional **) Key Takeaway ...
  let cleaned = text.replace(
    /^>\s*(?:\*\*|__)?\s*Key\s*Takeaways?\s*(?::|\*\*|__)[^\n]*(?:\n(?!#{1,6}|\n|---|\*|-|\d+\.|>)[^\n]*)*/gim,
    '',
  );
  // Remove standalone lines/paragraphs starting with Key Takeaway: or **Key Takeaway:**
  cleaned = cleaned.replace(
    /^(?:#{1,6}\s*)?(?:\*\*|__)?\s*Key\s*Takeaways?\s*(?::|\*\*|__)\s*:?[^\n]*(?:\n(?!#{1,6}|\n|---|\*|-|\d+\.|>)[^\n]*)*/gim,
    '',
  );
  // Clean up any double dividers left over
  cleaned = cleaned.replace(/---\s*\n\s*---/g, '---');
  return cleaned.trim();
}

/**
 * Normalizes squashed multiple-choice options (e.g. "A. option1 B. option2 C. option3 D. option4")
 * ONLY when all options A, B, C, D appear squashed together on a single line.
 */
export function formatSquashedText(text: string): string {
  if (!text) return '';
  let s = text;

  // 1. Only split squashed MCQ options if options A, B, C, D appear squashed on the same line
  if (/(?:^|\n).*\bA[\.\)]\s+.*\bB[\.\)]\s+.*\bC[\.\)]/i.test(s)) {
    s = s.replace(/(?:\b|\s)([A-D])[\.\)]\s+/g, '\n- **$1.** ');
  }

  // 2. Split squashed numbered items on the same line (e.g. "...end. 2. Second item ... 3. Third item")
  if (/(?:^|\n).*\b1[\.\)]\s+.*\b2[\.\)]\s+/i.test(s)) {
    s = s.replace(/([.!?])\s+(\d+)[\.\)]\s+/g, '$1\n\n$2. ');
  }

  // 3. Split squashed bullet items on the same line (e.g. "...end. • Second bullet • Third bullet")
  if (/(?:^|\n).*[•\-\*]\s+.*[•\-\*]\s+/i.test(s)) {
    s = s.replace(/([.!?])\s+[•\-\*]\s+/g, '$1\n\n- ');
  }

  return s;
}

export function parseMarkdown(input: string): Block[] {
  if (!input) return [];
  const formatted = formatSquashedText(input);
  const sanitized = cleanLatexMath(formatted);
  const normalized = sanitized.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const blocks: Block[] = [];

  let inCode = false;
  let codeLang: string | undefined = undefined;
  const codeBuf: string[] = [];

  const flushCode = () => {
    if (inCode || codeBuf.length > 0) {
      blocks.push({type: 'code', language: codeLang, text: codeBuf.join('\n')});
      codeBuf.length = 0;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // 1. Fenced Code Block delimiter
    if (trimmed.startsWith('```')) {
      if (inCode) {
        inCode = false;
        flushCode();
      } else {
        inCode = true;
        codeLang = trimmed.slice(3).trim() || undefined;
        codeBuf.length = 0;
      }
      continue;
    }

    if (inCode) {
      codeBuf.push(line);
      continue;
    }

    if (trimmed === '') continue;

    // 2. Horizontal Rule
    if (/^---+\s*$/.test(trimmed) || /^___+\s*$/.test(trimmed) || /^\*\*\*+\s*$/.test(trimmed)) {
      blocks.push({type: 'rule'});
      continue;
    }

    // 3. Headings (# H1 to #### H4)
    if (/^#{1,6}\s/.test(trimmed)) {
      const match = trimmed.match(/^#+/);
      const lvl = match ? Math.min(match[0].length, 4) : 1;
      const hType = `h${lvl}` as 'h1' | 'h2' | 'h3' | 'h4';
      const headingContent = trimmed.replace(/^#{1,6}\s*/, '');
      if (/^(\*\*|__)?\s*key\s*takeaways?/i.test(headingContent)) {
        continue;
      }
      const children = parseInline(headingContent);
      blocks.push({type: hType, children});
      continue;
    }

    // 4. Blockquotes
    if (/^>\s?/.test(trimmed)) {
      const quoteText = trimmed.replace(/^>\s?/, '');
      // Never render Key Takeaway callouts
      if (/^(\*\*|__)?\s*key\s*takeaways?\s*(:|\*\*|__)/i.test(quoteText) || /^key\s*takeaways?:/i.test(quoteText)) {
        continue;
      }
      if (
        blocks.length > 0 &&
        blocks[blocks.length - 1].type === 'quote' &&
        i > 0 &&
        /^>\s?/.test(lines[i - 1].trim())
      ) {
        const lastQuote = blocks[blocks.length - 1] as Extract<Block, {type: 'quote'}>;
        lastQuote.children.push({type: 'text', text: '\n'});
        lastQuote.children.push(...parseInline(quoteText));
      } else {
        blocks.push({type: 'quote', children: parseInline(quoteText)});
      }
      continue;
    }

    // 5. Tables: Detect header row + separator row + data rows
    if (isTableRow(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headerCells = parseRowCells(line);
      const headers = headerCells.map(c => parseInline(c));
      const rows: InlineNode[][][] = [];

      i += 1; // Skip separator line

      // Consume subsequent table data rows
      while (i + 1 < lines.length && isTableRow(lines[i + 1])) {
        i += 1;
        const rowCells = parseRowCells(lines[i]);
        rows.push(rowCells.map(c => parseInline(c)));
      }

      blocks.push({type: 'table', headers, rows});
      continue;
    }

    // 6. Bullet Lists (- , * , + , • )
    if (/^\s*[-*+•]\s+/.test(line)) {
      blocks.push({type: 'bullet', children: parseInline(line.replace(/^\s*[-*+•]\s+/, ''))});
      continue;
    }

    // 7. Numbered Lists (1. or 1) )
    const numbered = line.match(/^\s*(\d+)[\.\)]\s+(.*)$/);
    if (numbered) {
      blocks.push({type: 'numbered', index: Number(numbered[1]), children: parseInline(numbered[2])});
      continue;
    }

    // 8. Regular Paragraphs
    blocks.push({type: 'paragraph', children: parseInline(trimmed)});
  }

  flushCode();
  return blocks;
}
