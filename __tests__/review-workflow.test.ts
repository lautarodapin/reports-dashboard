/**
 * Tests for Review Workflow Endpoints
 * COLA-56: Implement review workflow
 */

import http from 'http';
import path from 'path';
import fs from 'fs';
import { spawn, ChildProcess } from 'child_process';

const TEST_PORT = 3004;
const COLA_ROOT = path.join(__dirname, '..', '..');
const ARTICLES_PATH = path.join(COLA_ROOT, 'output', 'articles.jsonl');
const SIDECAR_DIR = path.join(COLA_ROOT, 'reviews');
const ORIGINAL_ARTICLES_CONTENT = fs.readFileSync(ARTICLES_PATH, 'utf-8');

let serverProcess: ChildProcess;

interface Article {
  article_id: string;
  title: string;
  subtitle?: string;
  article_type: string;
  status: string;
  category: string;
  report_date: string;
  body: string;
  sources: string;
  created_at: string;
  updated_at: string;
}

interface ReviewHistoryEntry {
  action: string;
  from_status: string;
  to_status: string;
  reviewer: string;
  notes: string;
  section?: string | null;
  timestamp?: string;
}

interface ApiResponse {
  status: number;
  body: any;
}

const ARTICLES_FIXTURE: Article[] = [
  {
    article_id: 'art-review-001',
    title: 'Draft Article for Review',
    subtitle: 'Testing review workflow',
    article_type: 'scandal',
    status: 'draft',
    category: 'scandals',
    report_date: '2026-06-08',
    body: 'Test article body',
    sources: 'Test Source',
    created_at: '2026-06-08T12:00:00Z',
    updated_at: '2026-06-08T12:00:00Z'
  },
  {
    article_id: 'art-review-002',
    title: 'Article In Review',
    subtitle: 'Ready for review',
    article_type: 'milei-positive',
    status: 'in_review',
    category: 'milei-positive',
    report_date: '2026-06-08',
    body: 'Test article body',
    sources: 'Test Source',
    created_at: '2026-06-08T12:00:00Z',
    updated_at: '2026-06-08T12:00:00Z'
  },
  {
    article_id: 'art-review-003',
    title: 'Needs Corrections Article',
    subtitle: 'Has issues',
    article_type: 'kirchnerism-negative',
    status: 'needs_corrections',
    category: 'kirchnerism-negative',
    report_date: '2026-06-08',
    body: 'Test article body',
    sources: 'Test Source',
    created_at: '2026-06-08T12:00:00Z',
    updated_at: '2026-06-08T12:00:00Z'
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
  
  for (const article of ARTICLES_FIXTURE) {
    const sidecarPath = path.join(SIDECAR_DIR, `${article.article_id}.json`);
    if (fs.existsSync(sidecarPath)) fs.unlinkSync(sidecarPath);
  }

  serverProcess = spawn('node', [path.join(__dirname, '..', 'dist', 'server.js')], {
    env: { ...process.env, PORT: String(TEST_PORT), OUTPUT_DIR: path.join(COLA_ROOT, 'output'), REVIEWS_DIR: SIDECAR_DIR },
    stdio: 'pipe'
  });

  await new Promise<void>((resolve) => {
    const timeout = setTimeout(resolve, 3000);
    serverProcess.stdout!.on('data', (data: Buffer) => {
      if (data.toString().includes('Article API:')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    serverProcess.stderr!.on('data', (data: Buffer) => {
      console.error('Server stderr:', data.toString());
    });
  });
});

beforeEach(async () => {
  fs.writeFileSync(ARTICLES_PATH, ARTICLES_FIXTURE.map(a => JSON.stringify(a)).join('\n'));
  for (const article of ARTICLES_FIXTURE) {
    const sidecarPath = path.join(SIDECAR_DIR, `${article.article_id}.json`);
    if (fs.existsSync(sidecarPath)) fs.unlinkSync(sidecarPath);
  }
});

afterAll(() => {
  fs.writeFileSync(ARTICLES_PATH, ORIGINAL_ARTICLES_CONTENT);
  for (const article of ARTICLES_FIXTURE) {
    const sidecarPath = path.join(SIDECAR_DIR, `${article.article_id}.json`);
    if (fs.existsSync(sidecarPath)) fs.unlinkSync(sidecarPath);
  }
  if (serverProcess) serverProcess.kill();
});

// ============================================================================
// 1. SUBMIT FOR REVIEW
// ============================================================================

describe('POST /api/articles/:id/review - submit_for_review', () => {
  test('transitions draft to in_review', async () => {
    const res = await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'submit_for_review',
      notes: 'Ready for review',
      reviewer: 'test-user'
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('in_review');
    expect(res.body.review_history).toBeDefined();
    expect(res.body.review_history.length).toBe(1);
    expect(res.body.review_history[0].action).toBe('submit_for_review');
    expect(res.body.review_history[0].from_status).toBe('draft');
    expect(res.body.review_history[0].to_status).toBe('in_review');
  });

  test('rejects submit_for_review from in_review status', async () => {
    const res = await makeRequest('/api/articles/art-review-002/review', 'POST', {
      action: 'submit_for_review',
      notes: 'Cannot submit again',
      reviewer: 'test-user'
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Cannot submit for review');
  });
});

// ============================================================================
// 2. APPROVE
// ============================================================================

describe('POST /api/articles/:id/review - approve', () => {
  test('transitions in_review to approved', async () => {
    const res = await makeRequest('/api/articles/art-review-002/review', 'POST', {
      action: 'approve',
      notes: 'Looks good',
      reviewer: 'test-user'
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('approved');
    expect(res.body.review_history).toBeDefined();
    expect(res.body.review_history.length).toBe(1);
    expect(res.body.review_history[0].action).toBe('approve');
  });

  test('rejects approve from draft status', async () => {
    const res = await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'approve',
      notes: 'Cannot approve draft',
      reviewer: 'test-user'
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Cannot approve');
  });
});

// ============================================================================
// 3. REJECT
// ============================================================================

describe('POST /api/articles/:id/review - reject', () => {
  test('transitions in_review to rejected', async () => {
    const res = await makeRequest('/api/articles/art-review-002/review', 'POST', {
      action: 'reject',
      notes: 'Not suitable',
      reviewer: 'test-user'
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('rejected');
    expect(res.body.review_history).toBeDefined();
    expect(res.body.review_history[0].action).toBe('reject');
  });
});

// ============================================================================
// 4. REQUEST CHANGES
// ============================================================================

describe('POST /api/articles/:id/review - request_changes', () => {
  test('transitions in_review to needs_corrections', async () => {
    const res = await makeRequest('/api/articles/art-review-002/review', 'POST', {
      action: 'request_changes',
      notes: 'Needs more sources',
      reviewer: 'test-user'
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('needs_corrections');
    expect(res.body.review_history).toBeDefined();
    expect(res.body.review_history[0].action).toBe('request_changes');
  });
});

// ============================================================================
// 5. SECTION APPROVE
// ============================================================================

describe('POST /api/articles/:id/review - section_approve', () => {
  test('records section approval with section name', async () => {
    const res = await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'section_approve',
      notes: 'This section looks good',
      reviewer: 'test-user',
      section: 'Sources'
    });
    expect(res.status).toBe(200);
    expect(res.body.review_history).toBeDefined();
    expect(res.body.review_history.length).toBe(1);
    expect(res.body.review_history[0].action).toBe('section_approve');
    expect(res.body.review_history[0].section).toBe('Sources');
  });

  test('rejects section_approve without section', async () => {
    const res = await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'section_approve',
      notes: 'Missing section',
      reviewer: 'test-user'
    });
    expect(res.status).toBe(400);
    expect(res.body.errors).toBeDefined();
    expect(res.body.errors[0]).toContain('section');
  });
});

// ============================================================================
// 6. VALIDATION
// ============================================================================

describe('POST /api/articles/:id/review - validation', () => {
  test('rejects invalid action', async () => {
    const res = await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'invalid_action',
      notes: 'Bad action',
      reviewer: 'test-user'
    });
    expect(res.status).toBe(400);
    expect(res.body.errors).toBeDefined();
    expect(res.body.errors[0]).toContain('Invalid action');
  });

  test('rejects invalid notes type', async () => {
    const res = await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'submit_for_review',
      notes: 12345,
      reviewer: 'test-user'
    });
    expect(res.status).toBe(400);
    expect(res.body.errors[0]).toContain('notes');
  });

  test('rejects invalid reviewer type', async () => {
    const res = await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'submit_for_review',
      notes: 'Test',
      reviewer: 12345
    });
    expect(res.status).toBe(400);
    expect(res.body.errors[0]).toContain('reviewer');
  });

  test('returns 404 for non-existent article', async () => {
    const res = await makeRequest('/api/articles/art-nonexistent/review', 'POST', {
      action: 'approve',
      notes: 'Test',
      reviewer: 'test-user'
    });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Article not found');
  });
});

// ============================================================================
// 7. REVIEW HISTORY
// ============================================================================

describe('GET /api/articles/:id/reviews', () => {
  test('returns review history for article', async () => {
    await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'submit_for_review',
      notes: 'Test submission',
      reviewer: 'test-user'
    });
    
    const res = await makeRequest('/api/articles/art-review-001/reviews');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0].action).toBe('submit_for_review');
  });

  test('returns empty array for article with no history', async () => {
    const res = await makeRequest('/api/articles/art-review-003/reviews');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});

// ============================================================================
// 8. STATUS TRANSITION VALIDATION ON PATCH
// ============================================================================

describe('PATCH status transition validation', () => {
  test('rejects invalid transition from draft to approved', async () => {
    const res = await makeRequest('/api/articles/art-review-001', 'PATCH', { status: 'approved' });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid status transition');
    expect(res.body.allowedTransitions).toBeDefined();
  });

  test('allows valid transition from draft to in_review', async () => {
    const res = await makeRequest('/api/articles/art-review-001', 'PATCH', { status: 'in_review' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('in_review');
  });

  test('allows valid transition from in_review to approved', async () => {
    const res = await makeRequest('/api/articles/art-review-002', 'PATCH', { status: 'approved' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('approved');
  });

  test('rejects invalid transition from approved to draft', async () => {
    const res = await makeRequest('/api/articles/art-review-002', 'PATCH', { status: 'draft' });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid status transition');
  });
});

// ============================================================================
// 9. REVIEW HISTORY ACCUMULATION
// ============================================================================

describe('Review history accumulation', () => {
  test('multiple reviews accumulate in history', async () => {
    await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'submit_for_review',
      notes: 'First submission',
      reviewer: 'user-1'
    });

    await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'request_changes',
      notes: 'Needs work',
      reviewer: 'user-2'
    });

    await makeRequest('/api/articles/art-review-001/review', 'POST', {
      action: 'submit_for_review',
      notes: 'Resubmitted',
      reviewer: 'user-1'
    });

    const res = await makeRequest('/api/articles/art-review-001/reviews');
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(3);
    expect(res.body[0].action).toBe('submit_for_review');
    expect(res.body[1].action).toBe('request_changes');
    expect(res.body[2].action).toBe('submit_for_review');
  });
});