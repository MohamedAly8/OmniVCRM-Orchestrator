import 'dotenv/config';
import path from 'path';
import { processTranscriptFile, printSummary } from './orchestrator.js';

async function main(): Promise<void> {
  const filePath = process.argv[2];

  if (!filePath) {
    console.error('Usage: ts-node src/index.ts <path/to/PROJ-123_meeting.txt>');
    process.exit(1);
  }

  const resolved = path.resolve(filePath);
  console.log(`\n🚀 SprintSync — processing: ${resolved}`);

  const results = await processTranscriptFile(resolved);

  if (results.length === 0) {
    console.log('\n⚠️  No stories found. Make sure the filename contains a story ID (e.g. PROJ-123_meeting.txt)');
    process.exit(1);
  }

  printSummary(results);

  const anyFailed = results.some(r => !r.success);
  process.exit(anyFailed ? 1 : 0);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
