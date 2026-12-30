import type { LanguageRegistration } from 'shiki';

// A Shiki language for `text/event-stream`, fenced as `sse`. A line that starts with a colon is a comment: Marfa's keep-alive and "connected" lines.

const field = { name: 'entity.name.tag.sse' };
const colon = { name: 'punctuation.separator.key-value.sse' };

export const sseLanguage: LanguageRegistration = {
  name: 'sse',
  scopeName: 'source.sse',
  embeddedLangs: ['json'],
  repository: {},
  patterns: [
    { match: '^:.*$', name: 'comment.line.sse' },
    {
      begin: '^(data)(:)[ \\t]?',
      beginCaptures: { '1': field, '2': colon },
      end: '$',
      patterns: [{ include: 'source.json' }],
    },
    {
      match: '^([A-Za-z][\\w-]*)(:)[ \\t]?(.*)$',
      captures: { '1': field, '2': colon, '3': { name: 'string.unquoted.sse' } },
    },
  ],
};
