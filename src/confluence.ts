import axios from 'axios';
import { ExtractionResult, ConfluenceIssueLogRow } from './types.js';

const confBase = () => process.env.CONFLUENCE_BASE_URL!;
const auth = () => ({
  username: process.env.CONFLUENCE_EMAIL!,
  password: process.env.CONFLUENCE_API_TOKEN!,
});
const pageId = () => process.env.CONFLUENCE_PAGE_ID!;

// The marker comment we look for to find the issue log table
const ISSUE_LOG_MARKER = '<!-- sprint-sync-issue-log -->';

interface PageVersion {
  number: number;
  title: string;
  body: string;
}

async function getPage(): Promise<PageVersion> {
  const url = `${confBase()}/rest/api/content/${pageId()}?expand=body.storage,version`;
  const res = await axios.get(url, { auth: auth() });
  return {
    number: res.data.version.number,
    title: res.data.title,
    body: res.data.body.storage.value,
  };
}

async function updatePage(version: number, title: string, body: string): Promise<void> {
  const url = `${confBase()}/rest/api/content/${pageId()}`;
  await axios.put(
    url,
    {
      version: { number: version + 1 },
      title,
      type: 'page',
      body: { storage: { value: body, representation: 'storage' } },
    },
    { auth: auth() }
  );
}

function buildTableRow(row: ConfluenceIssueLogRow): string {
  return `<tr>
    <td>${row.date}</td>
    <td><a href="${row.sourceLink}">${row.storyId}</a></td>
    <td>${row.source}</td>
    <td>${row.changeSummary}</td>
    <td><ac:structured-macro ac:name="status"><ac:parameter ac:name="colour">${statusColor(row.status)}</ac:parameter><ac:parameter ac:name="title">${row.status}</ac:parameter></ac:structured-macro></td>
  </tr>`;
}

function statusColor(status: ConfluenceIssueLogRow['status']): string {
  return status === 'Open' ? 'Red' : status === 'Acknowledged' ? 'Yellow' : 'Green';
}

const TABLE_TEMPLATE = `${ISSUE_LOG_MARKER}
<table data-sprint-sync="issue-log">
  <tbody>
    <tr>
      <th>Date</th>
      <th>Story</th>
      <th>Source</th>
      <th>Change summary</th>
      <th>Status</th>
    </tr>
    <!-- rows -->
  </tbody>
</table>`;

export async function appendToIssueLog(result: ExtractionResult): Promise<void> {
  if (result.changes.length === 0) return;

  const page = await getPage();
  let body = page.body;

  // Create the issue log table if it doesn't exist yet
  if (!body.includes(ISSUE_LOG_MARKER)) {
    console.log('[Confluence] Issue log table not found — creating it at the bottom of the page');
    body = body + '\n<h2>Issue Log</h2>\n' + TABLE_TEMPLATE;
  }

  // Build one row per change
  const rows = result.changes.map(change => {
    const row: ConfluenceIssueLogRow = {
      date: new Date(result.timestamp).toLocaleDateString('en-CA'), // YYYY-MM-DD
      storyId: result.storyId,
      source:
        result.source === 'zoom_transcript'
          ? `Zoom: ${result.meetingTitle ?? result.sourceRef}`
          : `Mattermost: ${result.sourceRef}`,
      changeSummary: change.summary,
      status: 'Open',
      sourceLink: buildJiraLink(result.storyId),
    };
    return buildTableRow(row);
  });

  // Insert new rows before the closing </tbody>
  const newRows = rows.join('\n');
  const updatedBody = body.replace(
    '<!-- rows -->',
    `<!-- rows -->\n${newRows}`
  );

  await updatePage(page.number, page.title, updatedBody);
  console.log(
    `[Confluence] ✅ Appended ${result.changes.length} row(s) to issue log on page ${pageId()}`
  );
}

function buildJiraLink(storyId: string): string {
  return `${process.env.JIRA_BASE_URL}/browse/${storyId}`;
}

export async function verifyConfluenceConnection(): Promise<boolean> {
  try {
    const res = await axios.get(`${confBase()}/rest/api/user/current`, { auth: auth() });
    console.log(`[Confluence] Connected as: ${res.data.displayName}`);
    return true;
  } catch {
    console.error(
      '[Confluence] Connection failed — check CONFLUENCE_BASE_URL, CONFLUENCE_EMAIL, CONFLUENCE_API_TOKEN'
    );
    return false;
  }
}
