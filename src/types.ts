// ─── Core domain types ────────────────────────────────────────────────────────

export type SourceType = 'zoom_transcript' | 'mattermost';

export interface RequirementChange {
  summary: string;          // One-sentence description of the change
  before: string | null;    // What it was before (if determinable)
  after: string;            // What it is now
  confidence: 'high' | 'medium' | 'low';
  rawExcerpt: string;       // The exact text that triggered this change
}

export interface ExtractionResult {
  storyId: string;          // e.g. PROJ-123
  source: SourceType;
  sourceRef: string;        // filename or Mattermost message URL
  timestamp: string;        // ISO 8601
  changes: RequirementChange[];
  meetingTitle?: string;    // For Zoom transcripts
  authorName?: string;      // For Mattermost messages
}

export interface JiraComment {
  storyId: string;
  body: string;             // Jira ADF markdown
}

export interface ConfluenceIssueLogRow {
  date: string;
  storyId: string;
  source: string;
  changeSummary: string;
  status: 'Open' | 'Acknowledged' | 'Resolved';
  sourceLink: string;
}

export interface ProcessingResult {
  success: boolean;
  storyId: string;
  source: SourceType;
  changesFound: number;
  jiraCommentPosted: boolean;
  confluenceRowAdded: boolean;
  error?: string;
}
