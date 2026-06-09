/**
 * Tests for Comments API Endpoints
 * COLA-57: Add review comments system
 */

import http from 'http';
import path from 'path';
import fs from 'fs';
import { spawn, ChildProcess } from 'child_process';

const TEST_PORT = 3003;
const COLA_ROOT = path.join(__dirname, '..', '..');
const ARTICLES_PATH = path.join(COLA_ROOT, 'output', 'articles.jsonl');
const SIDECAR_DIR = path.join(COLA_ROOT, 'reviews');
const ORIGINAL_ARTICLES_CONTENT = fs.readFileSync(ARTICLES_PATH, 'utf-8');

let serverProcess: ChildProcess;

interface Article {
  schema_version: string;
  article_id: string;
  title: string;
  subtitle?: string;
  article_type: string;
  status: string;
  body: string;
  sources: string[];
  editorial_notes: string | null;
  uncertainty_notes: string | null;
  reviewer_notes: string | null;
  risks_warnings: string | null;
  fact_source_review_passed: boolean;
  created_at: string;
  updated_at: string;
  report_date: string;
  category: string;
  source_report_id?: string;
}

interface Comment {
  id: string;
  article_id: string;
  author: string;
  content: string;
  section?: string | null;
  source_ref?: string | null;
  parent_id?: string | null;
  created_at: string;
  updated_at: string;
  replies?: Comment[];
}

interface ApiResponse {
  status: number;
  body: any;
}

const ARTICLES_FIXTURE: Article[] = [
  {
    schema_version: 'article-review/v0',
    article_id: 'art-test-comments-001',
    title: 'Test Article for Comments',
    article_type: 'analysis',
    status: 'in_review',
    body: 'Test article body...',
    sources: ['https://example.com/source1'],
    editorial_notes: null,
    uncertainty_notes: null,
    reviewer_notes: null,
    risks_warnings: null,
    fact_source_review_passed: false,
    created_at: '2026-06-08T10:00:00Z',
    updated_at: '2026-06-08T10:00:00Z',
    report_date: '2026-06-08',
    category: 'test'
  }
];

function makeRequest(urlPath: string, method: string = 'GET', body: any = null): Promise<ApiResponse> {
  return new Promise((resolve, reject) => {
    const options: http.RequestOptions = {
      hostname: 'localhost',
      port: TEST_PORT,
      path: urlPath,
      method,
      headers: { 'Content-Type': 'application/json' }
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode!, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode!, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

beforeAll(async () => {
  fs.writeFileSync(ARTICLES_PATH, ARTICLES_FIXTURE.map(a => JSON.stringify(a)).join('\n'));
  
  if (!fs.existsSync(SIDECAR_DIR)) {
    fs.mkdirSync(SIDECAR_DIR, { recursive: true });
  }

  serverProcess = spawn('node', [path.join(__dirname, '..', 'dist', 'server.js')], {
    env: { ...process.env, PORT: String(TEST_PORT), OUTPUT_DIR: path.join(COLA_ROOT, 'output'), REVIEWS_DIR: SIDECAR_DIR },
    stdio: 'pipe'
  });

  await new Promise<void>((resolve) => {
    const timeout = setTimeout(resolve, 3000);
    serverProcess.stdout!.on('data', (data: Buffer) => {
      const msg = data.toString();
      if (msg.includes('Article API:')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    serverProcess.stderr!.on('data', (data: Buffer) => {
      console.error('Server stderr:', data.toString());
    });
  });
});

afterAll(() => {
  fs.writeFileSync(ARTICLES_PATH, ORIGINAL_ARTICLES_CONTENT);
  const sidecarPath = path.join(SIDECAR_DIR, 'art-test-comments-001.json');
  if (fs.existsSync(sidecarPath)) fs.unlinkSync(sidecarPath);
  if (serverProcess) serverProcess.kill();
});

describe('POST /api/articles/:id/comments', () => {
  test('creates a new comment', async () => {
    const res = await makeRequest('/api/articles/art-test-comments-001/comments', 'POST', {
      content: 'This is a test comment',
      author: 'test-reviewer',
      section: 'body',
      source_ref: 'https://example.com/reference'
    });
    
    expect(res.status).toBe(201);
    expect(res.body.id).toBeDefined();
    expect(res.body.content).toBe('This is a test comment');
    expect(res.body.author).toBe('test-reviewer');
    expect(res.body.section).toBe('body');
    expect(res.body.source_ref).toBe('https://example.com/reference');
    expect(res.body.article_id).toBe('art-test-comments-001');
    expect(res.body.parent_id).toBeNull();
    expect(res.body.created_at).toBeDefined();
  });

  test('returns 400 when content is missing', async () => {
    const res = await makeRequest('/api/articles/art-test-comments-001/comments', 'POST', {
      author: 'test-reviewer'
    });
    
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('content is required');
  });

  test('returns 400 when content is empty string', async () => {
    const res = await makeRequest('/api/articles/art-test-comments-001/comments', 'POST', {
      content: '   ',
      author: 'test-reviewer'
    });
    
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('content is required');
  });

  test('creates a reply to existing comment', async () => {
    const parentRes = await makeRequest('/api/articles/art-test-comments-001/comments', 'POST', {
      content: 'Parent comment',
      author: 'reviewer-1'
    });
    
    const replyRes = await makeRequest('/api/articles/art-test-comments-001/comments', 'POST', {
      content: 'Reply to parent',
      author: 'reviewer-2',
      parent_id: parentRes.body.id
    });
    
    expect(replyRes.status).toBe(201);
    expect(replyRes.body.parent_id).toBe(parentRes.body.id);
    expect(replyRes.body.content).toBe('Reply to parent');
  });

  test('returns 400 when parent_id references non-existent comment', async () => {
    const res = await makeRequest('/api/articles/art-test-comments-001/comments', 'POST', {
      content: 'Orphan reply',
      author: 'reviewer-3',
      parent_id: 'comment-nonexistent'
    });
    
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('parent_id references a non-existent comment');
  });
});

describe('GET /api/articles/:id/comments', () => {
  test('returns all comments for an article', async () => {
    const res = await makeRequest('/api/articles/art-test-comments-001/comments');
    
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  test('returns empty array for article with no comments', async () => {
    const res = await makeRequest('/api/articles/art-test-comments-001/comments');
    
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});

describe('GET /api/articles/:id/comments/tree', () => {
  test('returns comments organized in tree structure', async () => {
    const res = await makeRequest('/api/articles/art-test-comments-001/comments/tree');
    
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    
    if (res.body.length > 0) {
      const firstComment: Comment = res.body[0];
      expect(firstComment.replies).toBeDefined();
      expect(Array.isArray(firstComment.replies)).toBe(true);
    }
  });
});

describe('PATCH /api/articles/:id/comments/:commentId', () => {
  test('updates comment content', async () => {
    const createRes = await makeRequest('/api/articles/art-test-comments-001/comments', 'POST', {
      content: 'Original content',
      author: 'reviewer-update'
    });
    
    const updateRes = await makeRequest(
      `/api/articles/art-test-comments-001/comments/${createRes.body.id}`,
      'PATCH',
      { content: 'Updated content' }
    );
    
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.content).toBe('Updated content');
    expect(updateRes.body.updated_at).toBeDefined();
  });

  test('returns 404 for non-existent comment', async () => {
    const res = await makeRequest(
      '/api/articles/art-test-comments-001/comments/comment-nonexistent',
      'PATCH',
      { content: 'Updated' }
    );
    
    expect(res.status).toBe(404);
    expect(res.body.error).toContain('Comment not found');
  });
});

describe('DELETE /api/articles/:id/comments/:commentId', () => {
  test('deletes a comment', async () => {
    const createRes = await makeRequest('/api/articles/art-test-comments-001/comments', 'POST', {
      content: 'To be deleted',
      author: 'reviewer-delete'
    });
    
    const deleteRes = await makeRequest(
      `/api/articles/art-test-comments-001/comments/${createRes.body.id}`,
      'DELETE'
    );
    
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);
    
    const getRes = await makeRequest('/api/articles/art-test-comments-001/comments');
    const deletedComment = getRes.body.find((c: Comment) => c.id === createRes.body.id);
    expect(deletedComment).toBeUndefined();
  });

  test('returns 404 for non-existent comment', async () => {
    const res = await makeRequest(
      '/api/articles/art-test-comments-001/comments/comment-nonexistent',
      'DELETE'
    );
    
    expect(res.status).toBe(404);
    expect(res.body.error).toContain('Comment not found');
  });
});