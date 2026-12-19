export type CharacterInsertStyle = 'bold' | 'dialogue' | 'badge';
export type PreviewDesignStyle = 'classic' | 'manga' | 'glow';

export interface FormattedSegment {
  kind: 'text' | 'bold' | 'badge' | 'speaker';
  text: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function formatCharacterInsert(name: string, style: CharacterInsertStyle): string {
  const clean = name.trim();
  if (!clean) return '';
  switch (style) {
    case 'dialogue':
      return `**${clean}:** `;
    case 'badge':
      return `【**${clean}**】 `;
    case 'bold':
    default:
      return `**${clean}** `;
  }
}

/**
 * Wraps plain-text occurrences of known character names in **...**
 * without double-wrapping names that are already bolded.
 */
export function autoBoldCharacterNames(text: string, characterNames: string[]): string {
  const uniqueNames = Array.from(
    new Set(characterNames.map((n) => n.trim()).filter((n) => n.length >= 2))
  ).sort((a, b) => b.length - a.length);

  if (!uniqueNames.length || !text) return text;

  const alt = uniqueNames.map(escapeRegex).join('|');
  // Match either an existing **...** block (leave untouched) or a plain character name
  const pattern = new RegExp(`(\\*\\*[^*\\n]+\\*\\*)|(${alt})`, 'g');
  return text.replace(pattern, (match, alreadyBold?: string, charName?: string) => {
    if (alreadyBold) return alreadyBold;
    return charName ? `**${charName}**` : match;
  });
}

/**
 * Safely splits a paragraph into typed formatting segments for React preview,
 * DOCX bold runs, and printable PDF HTML (never uses dangerouslySetInnerHTML).
 */
export function parseFormattedSegments(
  input: string,
  autoHighlightNames: string[] = []
): FormattedSegment[] {
  if (!input) return [];

  const source =
    autoHighlightNames.length > 0
      ? autoBoldCharacterNames(input, autoHighlightNames)
      : input;

  const segments: FormattedSegment[] = [];
  // Matches: 【**Name**】, **Name:**, **Name**:, **text**
  const tokenRegex = /【\*\*([^*\n【】]+?)\*\*】|\*\*([^*\n]+?:)\*\*|\*\*([^*\n]+?)\*\*(:|：)?/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', text: source.slice(lastIndex, match.index) });
    }

    if (match[1] !== undefined) {
      segments.push({ kind: 'badge', text: match[1].trim() });
    } else if (match[2] !== undefined) {
      segments.push({ kind: 'speaker', text: match[2].trim() });
    } else if (match[3] !== undefined) {
      const colon = match[4] || '';
      if (colon) {
        segments.push({ kind: 'speaker', text: `${match[3].trim()}${colon}` });
      } else {
        segments.push({ kind: 'bold', text: match[3] });
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < source.length) {
    segments.push({ kind: 'text', text: source.slice(lastIndex) });
  }

  return segments;
}

export function stripFormattingForSpeech(text: string): string {
  return text
    .replace(/【\*\*([^*【】]+?)\*\*】/g, '$1: ')
    .replace(/【([^【】]+?)】/g, '$1 ')
    .replace(/\*\*([^*]+?)\*\*/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function stripFormattingForTxt(text: string): string {
  return text
    .replace(/【\*\*([^*【】]+?)\*\*】/g, '【$1】')
    .replace(/\*\*([^*]+?)\*\*/g, '$1');
}
