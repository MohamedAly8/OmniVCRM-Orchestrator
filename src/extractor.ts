import Anthropic from '@anthropic-ai/sdk';
import { ExtractionResult, RequirementChange, SourceType } from './types.js';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `You are a requirements analyst embedded in a software development team.
Your job is to read meeting transcripts or Mattermost messages and extract requirement changes or decisions.

A requirement change is any statement that:
- Alters how a feature should behave
- Changes acceptance criteria for a story
- Contradicts or supersedes something previously agreed
- Adds or removes scope from a story
- Establishes a new technical constraint or business rule

You must respond ONLY with a valid JSON object. No preamble, no explanation, no markdown fences.

JSON schema:
{
  "changes": [
    {
      "summary": "One clear sentence describing the change",
      "before": "What the requirement was before, or null if not mentioned",
      "after": "What the requirement is now",
      "confidence": "high | medium | low",
      "rawExcerpt": "The exact quote from the source text that contains this change"
    }
  ],
  "meetingTitle": "Title or topic of the meeting if determinable, else null"
}

Confidence guide:
- high: Explicit agreement stated (e.g. "we decided", "agreed that", "requirement is now")
- medium: Strong implication of a change but not explicitly confirmed
- low: Possibly a change but ambiguous

If no requirement changes are found, return: { "changes": [], "meetingTitle": null }`;

export async function extractChangesFromTranscript(
  transcriptText: string,
  storyId: string,
  filename: string
): Promise<ExtractionResult> {
  const userPrompt = `Story ID: ${storyId}
Filename: ${filename}

TRANSCRIPT:
${transcriptText}

Extract all requirement changes or decisions related to story ${storyId}.`;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 2000,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userPrompt }],
  });

  const raw = response.content[0].type === 'text' ? response.content[0].text : '{}';

  let parsed: { changes: RequirementChange[]; meetingTitle?: string };
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.error('[Extractor] Failed to parse Claude response:', raw);
    parsed = { changes: [] };
  }

  return {
    storyId,
    source: 'zoom_transcript',
    sourceRef: filename,
    timestamp: new Date().toISOString(),
    changes: parsed.changes ?? [],
    meetingTitle: parsed.meetingTitle ?? undefined,
  };
}

export async function extractChangesFromMattermost(
  messages: MattermostMessage[],
  storyId: string,
  channelName: string
): Promise<ExtractionResult> {
  const formatted = messages
    .map(m => `[${m.timestamp}] ${m.username}: ${m.text}`)
    .join('\n');

  const userPrompt = `Story ID: ${storyId}
Channel: ${channelName}

MESSAGES:
${formatted}

Extract all requirement changes or decisions related to story ${storyId}.`;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 2000,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userPrompt }],
  });

  const raw = response.content[0].type === 'text' ? response.content[0].text : '{}';

  let parsed: { changes: RequirementChange[]; meetingTitle?: string };
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.error('[Extractor] Failed to parse Claude response:', raw);
    parsed = { changes: [] };
  }

  return {
    storyId,
    source: 'mattermost',
    sourceRef: `mattermost://channel/${channelName}`,
    timestamp: new Date().toISOString(),
    changes: parsed.changes ?? [],
    authorName: messages[0]?.username,
  };
}

export interface MattermostMessage {
  id: string;
  username: string;
  text: string;
  timestamp: string;
}
