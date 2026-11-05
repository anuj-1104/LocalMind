import {parseMarkdown, parseInline} from '../src/utils/markdown';
import {cleanMarkdownForSpeech} from '../src/services/tts';

describe('Markdown Parser', () => {
  it('parses headings correctly', () => {
    const blocks = parseMarkdown('# Heading 1\n## Heading 2\n### Heading 3');
    expect(blocks.length).toBe(3);
    expect(blocks[0].type).toBe('h1');
    expect(blocks[1].type).toBe('h2');
    expect(blocks[2].type).toBe('h3');
  });

  it('parses bold, italic and inline code', () => {
    const nodes = parseInline('This is **bold** and *italic* and `code`.');
    expect(nodes.some(n => n.type === 'bold')).toBe(true);
    expect(nodes.some(n => n.type === 'italic')).toBe(true);
    expect(nodes.some(n => n.type === 'code')).toBe(true);
  });

  it('parses code blocks', () => {
    const blocks = parseMarkdown('```typescript\nconst a = 10;\n```');
    expect(blocks.length).toBe(1);
    expect(blocks[0].type).toBe('code');
    if (blocks[0].type === 'code') {
      expect(blocks[0].text).toBe('const a = 10;');
      expect(blocks[0].language).toBe('typescript');
    }
  });

  it('parses bullet lists and quotes', () => {
    const blocks = parseMarkdown('- Item 1\n• Item 2\n* Item 3\n> Blockquote text');
    const bullets = blocks.filter(b => b.type === 'bullet');
    expect(bullets.length).toBe(3);
    expect(blocks.some(b => b.type === 'quote')).toBe(true);
  });

  it('parses numbered lists with period and parenthesis', () => {
    const blocks = parseMarkdown('1. First step\n2) Second step');
    const numbered = blocks.filter(b => b.type === 'numbered');
    expect(numbered.length).toBe(2);
  });

  it('parses structured voice assistant responses with bold titles and numbered lists', () => {
    const input = '1. **Supervised Learning**: This method uses labeled data to train the model.\n\n2. **Unsupervised Learning**: Unlike supervised learning, unsupervised learning does not require any labeled data.';
    const blocks = parseMarkdown(input);
    const numbered = blocks.filter(b => b.type === 'numbered');
    expect(numbered.length).toBe(2);
    expect(numbered[0].index).toBe(1);
    expect(numbered[1].index).toBe(2);

    const firstChildren = numbered[0].children;
    const firstBold = firstChildren.find(c => c.type === 'bold');
    expect(firstBold).toBeDefined();
    if (firstBold && firstBold.type === 'bold') {
      expect((firstBold.children[0] as any).text).toBe('Supervised Learning');
    }

    const secondChildren = numbered[1].children;
    const secondBold = secondChildren.find(c => c.type === 'bold');
    expect(secondBold).toBeDefined();
    if (secondBold && secondBold.type === 'bold') {
      expect((secondBold.children[0] as any).text).toBe('Unsupervised Learning');
    }
  });

  it('cleans LaTeX math blocks and symbols properly', () => {
    const mathInput = 'Here is the calculation:\n\\[\nz = w_1 \\times x_1 + b\n\\]\nResult: \\( \\frac{1}{2} \\leq 1 \\)';
    const blocks = parseMarkdown(mathInput);
    expect(blocks.length).toBeGreaterThanOrEqual(2);
    // Ensure no raw \[ or \] paragraphs remain
    const rawBracketBlock = blocks.find(b => b.type === 'paragraph' && (b.children[0] as any).text === '\\[');
    expect(rawBracketBlock).toBeUndefined();
  });
});

describe('TTS Speech Markdown & Symbol Cleaning', () => {
  it('strips all asterisks, hashes, and markdown symbols from speech text', () => {
    const input = '**Machine Learning (ML)** Machine Learning is a subfield of AI.\n\n### Key Concepts:\n1. **Data:** Large dataset [1].\n* **Models:** Neural networks.\n- **Testing:** 95% accuracy.\n| Header 1 | Header 2 |\n| --- | --- |\n| Cell A | Cell B |';
    const cleaned = cleanMarkdownForSpeech(input);

    expect(cleaned).not.toContain('*');
    expect(cleaned).not.toContain('#');
    expect(cleaned).not.toContain('|');
    expect(cleaned).not.toContain('[');
    expect(cleaned).not.toContain(']');
    expect(cleaned).toContain('Machine Learning (ML) Machine Learning is a subfield of AI.');
    expect(cleaned).toContain('Key Concepts:');
    expect(cleaned).toContain('Data: Large dataset.');
    expect(cleaned).toContain('Models: Neural networks.');
    expect(cleaned).toContain('Testing: 95% accuracy.');
  });

  it('cleans citations, code blocks, links, and ellipsis', () => {
    const input = 'Check out [LocalMind](https://localmind.ai) [2]...\n```python\nprint("hello")\n```\nDone!';
    const cleaned = cleanMarkdownForSpeech(input);

    expect(cleaned).not.toContain('https://');
    expect(cleaned).not.toContain('print(');
    expect(cleaned).not.toContain('`');
    expect(cleaned).toContain('Check out LocalMind');
    expect(cleaned).toContain('Done!');
  });

  it('checks c code message speech conversion', () => {
    const cMsg = `Here is the student result program in C:
\`\`\`c
#include <stdio.h>

int main() {
    int marks[5], total = 0;
    float percentage;
    printf("Enter marks for 5 subjects:\\n");
    for(int i = 0; i < 5; i++) {
        scanf("%d", &marks[i]);
        total += marks[i];
    }
    percentage = (float)total / 5;
    printf("Total: %d, Percentage: %.2f%%\\n", total, percentage);
    if(percentage >= 40) printf("Result: Pass\\n");
    else printf("Result: Fail\\n");
    return 0;
}
\`\`\`
You can compile and run this using gcc student.c -o student.`;
    const cleaned = cleanMarkdownForSpeech(cMsg);
    expect(cleaned).toContain('Here is the student result program in C:');
    expect(cleaned).toContain('Code in c.');
    expect(cleaned).toContain('student.c -o student');
  });

  it('splits long text into chunks cleanly without exceeding limit', () => {
    const { splitTextIntoChunks } = require('../src/services/tts');
    const paragraph = 'This is a complete and descriptive sentence explaining local AI systems in depth. ';
    const longText = paragraph.repeat(50); // ~4,100 characters

    const chunks = splitTextIntoChunks(longText, 1000);
    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(1050);
      expect(chunk.trim().length).toBeGreaterThan(0);
    }
    // Recombined chunks should cover all sentences
    const totalChars = chunks.reduce((acc: number, c: string) => acc + c.length, 0);
    expect(totalChars).toBeGreaterThan(3900);
  });
});
