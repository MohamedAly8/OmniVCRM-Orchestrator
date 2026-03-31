import 'dotenv/config';
import { extractChangesFromTranscript, extractChangesFromMattermost } from './extractor.js';
import { postJiraComment } from './jira.js';
import { appendToIssueLog } from './confluence.js';
import { parseTranscriptFile, archiveTranscript } from './parser.js';
import { ProcessingResult, ExtractionResult } from './types.js';

// ─── Process a single Zoom transcript file ────────────────────────────────────

export async function processTranscriptFile(filePath: string): Promise<ProcessingResult[]> {
  console.log(`\n[Orchestrator] Processing transcript: ${filePath}`);

  const parsed = await parseTranscriptFile(filePath);
  if (parsed.length === 0) {
    return [];
  }

  const results: ProcessingResult[] = [];

  for (const { storyId, filename, content } of parsed) {
    console.log(`[Orchestrator] Extracting changes for story: ${storyId}`);

    let result: ProcessingResult = {
      success: false,
      storyId,
      source: 'zoom_transcript',
      changesFound: 0,
      jiraCommentPosted: false,
      confluenceRowAdded: false,
    };

    try {
      const extraction = await extractChangesFromTranscript(content, storyId, filename);

      console.log(
        `[Orchestrator] Found ${extraction.changes.length} change(s) for ${storyId}`
      );

      result.changesFound = extraction.changes.length;

      if (extraction.changes.length > 0) {
        await postJiraComment(extraction);
        result.jiraCommentPosted = true;

        await appendToIssueLog(extraction);
        result.confluenceRowAdded = true;
      }

      result.success = true;
    } catch (err: any) {
      result.error = err.message;
      console.error(`[Orchestrator] ❌ Error processing ${storyId}:`, err.message);
    }

    results.push(result);
  }

  // Archive the file after processing all story IDs from it
  try {
    await archiveTranscript(filePath);
  } catch (err: any) {
    console.warn(`[Orchestrator] Could not archive ${filePath}:`, err.message);
  }

  return results;
}

// ─── Process Mattermost messages for a story ──────────────────────────────────

export async function processMattermostMessages(
  messages: import('./extractor.js').MattermostMessage[],
  storyId: string,
  channelName: string
): Promise<ProcessingResult> {
  console.log(`\n[Orchestrator] Processing Mattermost messages for story: ${storyId}`);

  let result: ProcessingResult = {
    success: false,
    storyId,
    source: 'mattermost',
    changesFound: 0,
    jiraCommentPosted: false,
    confluenceRowAdded: false,
  };

  try {
    const extraction = await extractChangesFromMattermost(messages, storyId, channelName);

    console.log(
      `[Orchestrator] Found ${extraction.changes.length} change(s) for ${storyId}`
    );

    result.changesFound = extraction.changes.length;

    if (extraction.changes.length > 0) {
      await postJiraComment(extraction);
      result.jiraCommentPosted = true;

      await appendToIssueLog(extraction);
      result.confluenceRowAdded = true;
    }

    result.success = true;
  } catch (err: any) {
    result.error = err.message;
    console.error(`[Orchestrator] ❌ Error processing Mattermost for ${storyId}:`, err.message);
  }

  return result;
}

// ─── Print a processing summary ───────────────────────────────────────────────

export function printSummary(results: ProcessingResult[]): void {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Sprint Sync — Processing Summary');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  for (const r of results) {
    const icon = r.success ? '✅' : '❌';
    const jira = r.jiraCommentPosted ? '✓ Jira' : '– Jira';
    const conf = r.confluenceRowAdded ? '✓ Confluence' : '– Confluence';
    console.log(
      `${icon} ${r.storyId.padEnd(12)} | ${r.changesFound} change(s) | ${jira} | ${conf}${
        r.error ? `\n   ↳ Error: ${r.error}` : ''
      }`
    );
  }

  const total = results.length;
  const succeeded = results.filter(r => r.success).length;
  const totalChanges = results.reduce((sum, r) => sum + r.changesFound, 0);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`${succeeded}/${total} stories processed | ${totalChanges} total change(s) found`);
}
