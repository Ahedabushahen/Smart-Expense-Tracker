import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { keywordGroups } from '../src/suggest/keyword-data.js';

export const frontendKeywordFile = fileURLToPath(
  new URL('../../frontend/src/app/features/expenses/ai/repository/keyword-groups.ts', import.meta.url),
);

/** The exact text the generated Angular file must contain. */
export function generateKeywordFile() {
  const groups = keywordGroups
    .map((group) => {
      const words = group.keywords.map((word) => JSON.stringify(word)).join(', ');
      return `  { category: ${JSON.stringify(group.category)}, keywords: [${words}] },`;
    })
    .join('\n');

  return (
    `// GENERATED from backend/src/keyword-data.js. Do not edit by hand.\n` +
    `// After changing the backend list, run "npm run sync-keywords" in backend/.\n` +
    `export interface KeywordGroup {\n  category: string;\n  keywords: string[];\n}\n\n` +
    `export const keywordGroups: KeywordGroup[] = [\n${groups}\n];\n`
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(frontendKeywordFile, generateKeywordFile());
  console.log(`Wrote ${frontendKeywordFile}`);
}

export function readFrontendKeywordFile() {
  return readFileSync(frontendKeywordFile, 'utf8');
}
