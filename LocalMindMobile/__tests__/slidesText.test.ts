import { cleanSlideText } from '../src/services/slidesService';

describe('cleanSlideText formatting & filename preservation', () => {
  it('preserves snake_case underscores in filenames while cleaning markdown emphasis', () => {
    expect(cleanSlideText('os_memory_management.txt')).toBe('os_memory_management.txt');
    expect(cleanSlideText('Database_ACID_and_SQLite_WAL.txt')).toBe('Database_ACID_and_SQLite_WAL.txt');
    expect(cleanSlideText('Here is _important_ text in **notes**')).toBe('Here is important text in notes');
  });

  it('strips stacked Introduction / Presentation prefixes cleanly', () => {
    expect(cleanSlideText('Introduction: Presentation: os_memory_management.txt')).toBe(
      'os_memory_management.txt',
    );
    expect(cleanSlideText('Overview: Study Flashcards: neural_nets_v2.pdf')).toBe(
      'neural_nets_v2.pdf',
    );
  });
});
