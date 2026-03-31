import 'dotenv/config';
import chokidar from 'chokidar';
import path from 'path';
import { processTranscriptFile, processMattermostMessages, printSummary } from './orchestrator.js';
import { fetchNewMattermostPosts, verifyMattermostConnection } from './mattermost.js';
import { verifyJiraConnection } from './jira.js';
import { verifyConfluenceConnection } from './confluence.js';

const TRANSCRIPTS_DIR = process.env.TRANSCRIPTS_DIR ?? './transcripts';
const POLL_INTERVAL = parseInt(process.env.MATTERMOST_POLL_INTERVAL_MS ?? '60000', 10);
const CHANNEL_IDS = (process.env.MATTERMOST_CHANNEL_IDS ?? '').split(',').filter(Boolean);

async function verifyConnections(): Promise<boolean> {
  console.log('\n🔌 Verifying connections...');
  const [jira, confluence, mattermost] = await Promise.all([
    verifyJiraConnection(),
    verifyConfluenceConnection(),
    CHANNEL_IDS.length > 0 ? verifyMattermostConnection() : Promise.resolve(true),
  ]);

  if (!jira || !confluence) {
    console.error('\n❌ One or more required connections failed. Check your .env file.');
    return false;
  }
  return true;
}

async function pollMattermost(): Promise<void> {
  if (CHANNEL_IDS.length === 0) return;

  for (const channelId of CHANNEL_IDS) {
    try {
      const posts = await fetchNewMattermostPosts(channelId);
      for (const post of posts) {
        if (!post.storyId) continue;
        const result = await processMattermostMessages(
          post.messages,
          post.storyId,
          post.channelName
        );
        printSummary([result]);
      }
    } catch (err: any) {
      console.error(`[Watcher] Mattermost poll error for channel ${channelId}:`, err.message);
    }
  }
}

async function main(): Promise<void> {
  console.log('');
  console.log('╔══════════════════════════════════════╗');
  console.log('║         SprintSync Watcher           ║');
  console.log('╚══════════════════════════════════════╝');

  const ok = await verifyConnections();
  if (!ok) process.exit(1);

  // ─── Watch transcript directory ─────────────────────────────
  console.log(`\n📁 Watching for transcripts in: ${path.resolve(TRANSCRIPTS_DIR)}`);

  const watcher = chokidar.watch(`${TRANSCRIPTS_DIR}/*.txt`, {
    ignored: /\/done\//,
    persistent: true,
    awaitWriteFinish: { stabilityThreshold: 1500, pollInterval: 300 },
  });

  watcher.on('add', async (filePath: string) => {
    console.log(`\n📄 New transcript detected: ${path.basename(filePath)}`);
    try {
      const results = await processTranscriptFile(filePath);
      printSummary(results);
    } catch (err: any) {
      console.error('[Watcher] Unhandled error:', err.message);
    }
  });

  watcher.on('error', (err: Error) => console.error('[Watcher] File watcher error:', err));

  console.log(`\n💬 Polling Mattermost every ${POLL_INTERVAL / 1000}s`);
  if (CHANNEL_IDS.length === 0) {
    console.log('   (No channels configured — set MATTERMOST_CHANNEL_IDS in .env)');
  }

  // ─── Mattermost polling loop ─────────────────────────────────
  await pollMattermost(); // immediate first run
  setInterval(pollMattermost, POLL_INTERVAL);

  console.log('\n✅ SprintSync is running. Drop .txt files into the transcripts/ directory.\n');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
