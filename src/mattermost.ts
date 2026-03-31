import axios from 'axios';
import { MattermostMessage } from './extractor.js';

const mmBase = () => process.env.MATTERMOST_BASE_URL!;
const headers = () => ({ Authorization: `Bearer ${process.env.MATTERMOST_TOKEN}` });

// Tracks the last-seen post timestamp per channel to avoid reprocessing
const lastSeenTimestamp: Record<string, number> = {};

export interface MattermostPost {
  messages: MattermostMessage[];
  channelName: string;
  storyId: string | null;
}

// Parses story IDs mentioned in a message, e.g. "PROJ-123" or "[PROJ-456]"
function extractStoryIds(text: string): string[] {
  const matches = text.match(/\b([A-Z]+-\d+)\b/g);
  return matches ? [...new Set(matches)] : [];
}

export async function fetchNewMattermostPosts(channelId: string): Promise<MattermostPost[]> {
  const since = lastSeenTimestamp[channelId] ?? Date.now() - 60 * 60 * 1000; // default: last hour on first run

  const url = `${mmBase()}/api/v4/channels/${channelId}/posts?since=${since}`;
  const res = await axios.get(url, { headers: headers() });

  const posts = res.data?.posts ?? {};
  const order: string[] = res.data?.order ?? [];

  if (order.length === 0) return [];

  // Update last-seen to the most recent post
  const channelInfo = await getChannelInfo(channelId);
  const allMessages: MattermostMessage[] = order.map(postId => {
    const post = posts[postId];
    return {
      id: post.id,
      username: post.props?.override_username ?? 'unknown',
      text: post.message,
      timestamp: new Date(post.create_at).toISOString(),
    };
  });

  // Update cursor
  const newest = Math.max(...order.map(id => posts[id].create_at));
  lastSeenTimestamp[channelId] = newest + 1;

  // Group messages by the story IDs they mention
  const byStory: Record<string, MattermostMessage[]> = {};
  for (const msg of allMessages) {
    const ids = extractStoryIds(msg.text);
    for (const id of ids) {
      if (!byStory[id]) byStory[id] = [];
      byStory[id].push(msg);
    }
  }

  return Object.entries(byStory).map(([storyId, messages]) => ({
    messages,
    channelName: channelInfo.name,
    storyId,
  }));
}

async function getChannelInfo(channelId: string): Promise<{ name: string }> {
  try {
    const res = await axios.get(`${mmBase()}/api/v4/channels/${channelId}`, {
      headers: headers(),
    });
    return { name: res.data.display_name ?? channelId };
  } catch {
    return { name: channelId };
  }
}

export async function verifyMattermostConnection(): Promise<boolean> {
  try {
    const res = await axios.get(`${mmBase()}/api/v4/users/me`, { headers: headers() });
    console.log(`[Mattermost] Connected as: ${res.data.username}`);
    return true;
  } catch {
    console.error('[Mattermost] Connection failed — check MATTERMOST_BASE_URL and MATTERMOST_TOKEN');
    return false;
  }
}
