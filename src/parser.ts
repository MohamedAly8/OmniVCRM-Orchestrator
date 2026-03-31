import fs from 'fs/promises';
import path from 'path';

export interface ParsedTranscript {
  storyId: string;
  filename: string;
  content: string;
}

/**
 * Parses a transcript filename and reads its content.
 *
 * Supported filename formats:
 *   PROJ-123_meeting.txt
 *   PROJ-123_2026-03-30_standup.txt
 *   PROJ-123.txt
 *
 * Multiple story IDs in one transcript are also supported:
 *   PROJ-123_PROJ-456_meeting.txt  → returns two ParsedTranscripts
 */
export async function parseTranscriptFile(filePath: string): Promise<ParsedTranscript[]> {
  const filename = path.basename(filePath);
  const content = await fs.readFile(filePath, 'utf-8');

  // Extract all story IDs from the filename
  const storyIds = filename.match(/[A-Z]+-\d+/g);

  if (!storyIds || storyIds.length === 0) {
    console.warn(
      `[Parser] No story ID found in filename: ${filename}\n` +
        `  Expected format: PROJ-123_meeting.txt`
    );
    return [];
  }

  // Deduplicate
  const unique = [...new Set(storyIds)];

  return unique.map(storyId => ({
    storyId,
    filename,
    content,
  }));
}

/**
 * Moves a processed transcript to a "done" subdirectory to prevent reprocessing.
 */
export async function archiveTranscript(filePath: string): Promise<void> {
  const dir = path.dirname(filePath);
  const doneDir = path.join(dir, 'done');
  await fs.mkdir(doneDir, { recursive: true });
  const dest = path.join(doneDir, path.basename(filePath));
  await fs.rename(filePath, dest);
  console.log(`[Parser] Archived: ${path.basename(filePath)} → done/`);
}
