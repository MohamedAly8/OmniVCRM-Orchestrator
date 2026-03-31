# SprintSync

Automatically propagates requirement changes from Zoom transcripts and Mattermost to Jira story comments and Confluence issue logs.

## How it works

```
Zoom .txt transcript   →  Claude AI (extracts changes)  →  Jira story comment
Mattermost channel     →                                →  Confluence issue log row
```

**Filename convention for transcripts:**
```
PROJ-123_meeting.txt                     ← single story
PROJ-123_2026-03-30_standup.txt          ← with date
PROJ-123_PROJ-456_crossteam.txt          ← multiple stories
```

## Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
# Edit .env with your credentials
```

**Getting your tokens:**
- **Jira/Confluence API token:** https://id.atlassian.com/manage-profile/security/api-tokens
- **Mattermost bot token:** System Console → Integrations → Bot Accounts → Add Bot Account
- **Anthropic API key:** https://console.anthropic.com

### 3. Set your Confluence page ID
Find it in the URL of your design doc page:
`https://yourcompany.atlassian.net/wiki/spaces/PROJ/pages/123456789/Design+Doc`
                                                                    ^^^^^^^^^^^
Set `CONFLUENCE_PAGE_ID=123456789` in your `.env`.

## Usage

### Option A: Process a single transcript (one-shot)
```bash
# Compile TypeScript
npm run build

# Run on one file
node dist/index.js transcripts/PROJ-123_meeting.txt

# Or with ts-node (no compile step)
npx ts-node src/index.ts transcripts/PROJ-123_meeting.txt
```

### Option B: Continuous watcher (recommended)
```bash
npx ts-node src/watch.ts
```

Drop any `.txt` file into the `transcripts/` directory. It will be processed automatically, and archived to `transcripts/done/` when complete.

## What gets created

### Jira comment
Posted on the story with:
- Source (Zoom meeting title or Mattermost channel)
- Timestamp and source reference link
- One section per change: summary, before/after, confidence level, raw excerpt

### Confluence issue log
A table is appended to your design doc page (or created if it doesn't exist):

| Date | Story | Source | Change summary | Status |
|------|-------|--------|----------------|--------|
| 2026-03-30 | PROJ-123 | Zoom: Requirements Review | Remove join date from profile | Open |

## What's next (Phase 4)

The contradiction scanner will compare every new ingested change against the full corpus (Confluence page + all previous Jira comments) and flag semantic contradictions before they reach QA.

See the rollout plan for phases and milestones.
