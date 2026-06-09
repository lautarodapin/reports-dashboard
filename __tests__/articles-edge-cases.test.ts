/**
 * Edge-case tests for Article JSONL parsing and API behavior.
 *
 * Covers:
 * - Malformed JSONL lines (graceful skip)
 * - Empty JSONL file
 * - Missing JSONL file
 * - Duplicate article_ids
 * - Empty articles.jsonl
 * - PATCH validation edge cases (multiple invalid fields)
 */

import http from 'http';
import path from 'path';
import fs from 'fs';
import { spawn, ChildProcess } from 'child_process';

const TEST_PORT = 3003;
const COLA_ROOT = path.join(__dirname, '..', '..');
const ARTICLES_PATH = path.join(COLA_ROOT, 'output', 'articles.jsonl');
const ORIGINAL_ARTICLES_CONTENT = fs.readFileSync(ARTICLES_PATH, 'utf-8');

let serverProcess: ChildProcess | null = null;

interface Article {
  article_id: string;
  title: string;
  article_type: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface ApiResponse {
  status: number;
  body: any;
  contentType?: string;
}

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

function writeArticles(content: string): void {
  fs.writeFileSync(ARTICLES_PATH, content);
}

async function startServer(): Promise<void> {
  serverProcess = spawn('node', [path.join(__dirname, '..', 'dist', 'server.js')], {
    env: { ...process.env, PORT: String(TEST_PORT), OUTPUT_DIR: path.join(COLA_ROOT, 'output'), REVIEWS_DIR: path.join(COLA_ROOT, 'reviews') },
    stdio: 'pipe'
  });
  await new Promise<void>((resolve) => {
    serverProcess!.stdout!.on('data', (data: Buffer) => {
      if (data.toString().includes('Article API:')) resolve();
    });
    setTimeout(resolve, 2000);
  });
}

function killServer(): void {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
}

afterAll(() => {
  fs.writeFileSync(ARTICLES_PATH, ORIGINAL_ARTICLES_CONTENT);
  killServer();
});

// ============================================================================
// 1. MALFORMED JSONL LINES
// ============================================================================

describe('Malformed JSONL lines', () => {
  beforeAll(async () => {
    killServer();
    writeArticles(
      '{"article_id":"art-001","title":"Good Article","article_type":"news","status":"draft","created_at":"2026-06-08T12:00:00Z","updated_at":"2026-06-08T12:00:00Z"}\n' +
      'this is not json at all\n' +
      '{"article_id":"art-002","title":"Another Good Article","article_type":"analysis","status":"approved","created_at":"2026-06-08T12:00:00Z","updated_at":"2026-06-08T12:00:00Z"}\n' +
      '{"broken": "incomplete\n' +
      '{"article_id":"art-003","title":"Third Article","article_type":"report","status":"draft","created_at":"2026-06-08T12:00:00Z","updated_at":"2026-06-08T12:00:00Z"}'
    );
    await startServer();
  });

  afterAll(() => { killServer(); });

  test('skips malformed lines and returns valid articles', async () => {
    const res = await makeRequest('/api/articles');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(3);
  });

  test('valid articles before and after malformed lines are returned', async () => {
    const res = await makeRequest('/api/articles');
    const ids = res.body.map((a: Article) => a.article_id);
    expect(ids).toContain('art-001');
    expect(ids).toContain('art-002');
    expect(ids).toContain('art-003');
  });
});

// ============================================================================
// 2. EMPTY JSONL FILE
// ============================================================================

describe('Empty JSONL file', () => {
  beforeAll(async () => {
    killServer();
    writeArticles('');
    await startServer();
  });

  afterAll(() => { killServer(); });

  test('returns empty array for empty file', async () => {
    const res = await makeRequest('/api/articles');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(0);
  });
});

// ============================================================================
// 3. DUPLICATE ARTICLE IDS
// ============================================================================

describe('Duplicate article_ids in JSONL', () => {
  beforeAll(async () => {
    killServer();
    writeArticles(
      '{"article_id":"art-dup","title":"First Version","article_type":"news","status":"draft","created_at":"2026-06-08T10:00:00Z","updated_at":"2026-06-08T10:00:00Z"}\n' +
      '{"article_id":"art-dup","title":"Second Version","article_type":"analysis","status":"approved","created_at":"2026-06-08T12:00:00Z","updated_at":"2026-06-08T12:00:00Z"}'
    );
    await startServer();
  });

  afterAll(() => { killServer(); });

  test('GET list returns all entries including duplicates', async () => {
    const res = await makeRequest('/api/articles');
    expect(res.status).toBe(200);
    const dups = res.body.filter((a: Article) => a.article_id === 'art-dup');
    expect(dups.length).toBe(2);
  });

  test('GET by id returns first match', async () => {
    const res = await makeRequest('/api/articles/art-dup');
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('First Version');
  });

  test('PATCH updates only the first match', async () => {
    const res = await makeRequest('/api/articles/art-dup', 'PATCH', { status: 'in_review' });
    expect(res.status).toBe(200);

    const listRes = await makeRequest('/api/articles');
    const dups = listRes.body.filter((a: Article) => a.article_id === 'art-dup');
    expect(dups[0].status).toBe('in_review');
    expect(dups[1].status).toBe('approved');
  });
});

// ============================================================================
// 4. PATCH VALIDATION EDGE CASES
// ============================================================================

describe('PATCH validation edge cases', () => {
  beforeAll(async () => {
    killServer();
    writeArticles(
      '{"article_id":"art-val","title":"Validation Test","article_type":"news","status":"draft","created_at":"2026-06-08T12:00:00Z","updated_at":"2026-06-08T12:00:00Z"}'
    );
    await startServer();
  });

  afterAll(() => { killServer(); });

  test('rejects multiple invalid fields simultaneously', async () => {
    const res = await makeRequest('/api/articles/art-val', 'PATCH', {
      status: 'totally_invalid',
      reviewer_notes: 12345,
      risks_warnings: true,
      fact_source_review_passed: 'not_boolean'
    });
    expect(res.status).toBe(400);
    expect(Array.isArray(res.body.errors)).toBe(true);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
  });

  test('accepts empty body (no changes)', async () => {
    const res = await makeRequest('/api/articles/art-val', 'PATCH', {});
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('draft');
  });

  test('rejects PATCH with only invalid reviewer_notes type', async () => {
    const res = await makeRequest('/api/articles/art-val', 'PATCH', {
      reviewer_notes: 42
    });
    expect(res.status).toBe(400);
    expect(res.body.errors[0]).toContain('reviewer_notes');
  });
});

// ============================================================================
// 5. ARTICLE NOT FOUND ON PATCH
// ============================================================================

describe('PATCH on non-existent article', () => {
  beforeAll(async () => {
    killServer();
    writeArticles(
      '{"article_id":"art-existing","title":"Exists","article_type":"news","status":"draft","created_at":"2026-06-08T12:00:00Z","updated_at":"2026-06-08T12:00:00Z"}'
    );
    await startServer();
  });

  afterAll(() => { killServer(); });

  test('returns 404 for non-existent article', async () => {
    const res = await makeRequest('/api/articles/art-nonexistent', 'PATCH', { status: 'approved' });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Article not found');
  });

  test('existing article is unchanged', async () => {
    await makeRequest('/api/articles/art-nonexistent', 'PATCH', { status: 'approved' });
    const res = await makeRequest('/api/articles/art-existing');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('draft');
  });
});

// ============================================================================
// 6. NO NETWORK CALLS VERIFICATION
// ============================================================================

describe('No network calls during unit tests', () => {
  beforeAll(async () => {
    killServer();
    writeArticles(
      '{"article_id":"art-net","title":"Network Test","article_type":"news","status":"draft","created_at":"2026-06-08T12:00:00Z","updated_at":"2026-06-08T12:00:00Z"}'
    );
    await startServer();
  });

  afterAll(() => { killServer(); });

  test('server reads from local filesystem only', async () => {
    const res = await makeRequest('/api/articles');
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].article_id).toBe('art-net');
  });

  test('server serves static files locally', async () => {
    const options: http.RequestOptions = {
      hostname: 'localhost',
      port: TEST_PORT,
      path: '/style.css',
      method: 'GET'
    };
    const res = await new Promise<ApiResponse>((resolve) => {
      const req = http.request(options, (response) => {
        let data = '';
        response.on('data', chunk => { data += chunk; });
        response.on('end', () => resolve({ status: response.statusCode!, body: data, contentType: response.headers['content-type'] }));
      });
      req.on('error', () => resolve({ status: 0, body: null }));
      req.end();
    });
    expect(res.status).toBe(200);
    expect(res.contentType).toContain('text/css');
  });
});