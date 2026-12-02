import { createHash } from 'node:crypto';

const WHITESPACE_RUN = /\s+/g;

export const normalizeContent = (content: string): string =>
  content.normalize('NFC').trim().replace(WHITESPACE_RUN, ' ').toLowerCase();

export const hashContent = (content: string): string =>
  createHash('sha256').update(normalizeContent(content)).digest('hex');
