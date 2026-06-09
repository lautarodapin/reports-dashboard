/**
 * Tests for Article API Endpoints
 * COLA-41: Write tests for article API endpoints
 */

import http from 'http';
import path from 'path';
import fs from 'fs';
import { spawn, ChildProcess } from 'child_process';

const TEST_PORT = 3002;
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
  source_report_id: string;
}

interface Sidecar {
  reviewer_notes: string;
  risks_warnings: string;
  fact_source_review_passed: boolean;
  updated_at: string;
}

interface ApiResponse {
  status: number;
  body: any;
}

const ARTICLES_FIXTURE: Article[] = [
  {
    schema_version: 'article-review/v0',
    article_id: 'art-2026-06-08-001',
    title: 'Argentina Economic Outlook Q2 2026',
    subtitle: 'Analysis of recent policy changes',
    article_type: 'analysis',
    status: 'approved',
    body: 'Full article text here...',
    sources: ['https://reuters.com/article/123', 'https://bnamericas.com/en/article/456'],
    editorial_notes: 'Key analysis piece for weekly digest',
    uncertainty_notes: 'Economic projections may vary',
    reviewer_notes: null,
    risks_warnings: 'Unverified government source',
    fact_source_review_passed: false,
    created_at: '2026-06-08T12:00:00Z',
    updated_at: '2026-06-08T13:45:32.209Z',
    report_date: '2026-06-08',
    category: 'economy',
    source_report_id: 'rpt-2026-06-08-argentina'
  },
  {
    schema_version: 'article-review/v0',
    article_id: 'art-2026-06-08-002',
    title: "Milei's Foreign Policy Shifts",
    article_type: 'news',
    status: 'draft',
    body: 'New foreign policy direction...',
    sources: ['https://bbc.com/article/789'],
    editorial_notes: null,
    uncertainty_notes: null,
    reviewer_notes: null,
    risks_warnings: null,
    fact_source_review_passed: false,
    created_at: '2026-06-08T10:00:00Z',
    updated_at: '2026-06-08T10:00:00Z',
    report_date: '2026-06-08',
    category: 'politics',
    source_report_id: 'rpt-2026-06-08-argentina'
  },
  {
    schema_version: 'article-review/v0',
    article_id: 'art-2026-06-07-001',
    title: 'Weekly Security Summary',
    article_type: 'summary',
    status: 'approved',
    body: 'Summary of security incidents...',
    sources: [],
    editorial_notes: 'Approved for publishing',
    uncertainty_notes: null,
    reviewer_notes: 'Looks good',
    risks_warnings: null,
    fact_source_review_passed: true,
    created_at: '2026-06-07T15:00:00Z',
    updated_at: '2026-06-07T16:00:00Z',
    report_date: '2026-06-07',
    category: 'security',
    source_report_id: 'rpt-2026-06-07-security'
  }
];

const SIDECAR_FIXTURE: Record<string, Sidecar> = {
  'art-2026-06-08-001': {
    reviewer_notes: 'Approved after source verification',
    risks_warnings: 'Government source may be biased',
    fact_source_review_passed: false,
    updated_at: '2026-06-08T13:45:32.209Z'
  }
};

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

  for (const [articleId, sidecar] of Object.entries(SIDECAR_FIXTURE)) {
    const sidecarPath = path.join(SIDECAR_DIR, `${articleId}.json`);
    if (!fs.existsSync(SIDECAR_DIR)) fs.mkdirSync(SIDECAR_DIR, { recursive: true });
    fs.writeFileSync(sidecarPath, JSON.stringify(sidecar, null, 2));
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
  for (const articleId of Object.keys(SIDECAR_FIXTURE)) {
    const sidecarPath = path.join(SIDECAR_DIR, `${articleId}.json`);
    if (fs.existsSync(sidecarPath)) fs.unlinkSync(sidecarPath);
  }
  if (serverProcess) serverProcess.kill();
});

describe('GET /api/articles', () => {
  test('returns all articles', async () => {
    const res = await makeRequest('/api/articles');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(ARTICLES_FIXTURE.length);
  });

  test('filters articles by article_type', async () => {
    const res = await makeRequest('/api/articles?article_type=analysis');
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].article_type).toBe('analysis');
    expect(res.body[0].article_id).toBe('art-2026-06-08-001');
  });

  test('filters articles by status', async () => {
    const res = await makeRequest('/api/articles?status=approved');
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(2);
    expect(res.body.every((a: Article) => a.status === 'approved')).toBe(true);
  });

  test('filters articles by report_date', async () => {
    const res = await makeRequest('/api/articles?report_date=2026-06-08');
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(2);
    expect(res.body.every((a: Article) => a.report_date === '2026-06-08')).toBe(true);
  });

  test('filters articles by category', async () => {
    const res = await makeRequest('/api/articles?category=economy');
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].category).toBe('economy');
    expect(res.body[0].article_id).toBe('art-2026-06-08-001');
  });
});

describe('GET /api/articles/:id', () => {
  test('returns article detail for valid id', async () => {
    const res = await makeRequest('/api/articles/art-2026-06-08-001');
    expect(res.status).toBe(200);
    expect(res.body.article_id).toBe('art-2026-06-08-001');
    expect(res.body.title).toBe('Argentina Economic Outlook Q2 2026');
    expect(res.body.article_type).toBe('analysis');
    expect(res.body.status).toBe('approved');
  });

  test('returns 404 for non-existent article', async () => {
    const res = await makeRequest('/api/articles/art-nonexistent');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Article not found');
  });
});

describe('PATCH /api/articles/:id', () => {
  test('updates article status', async () => {
    const res = await makeRequest('/api/articles/art-2026-06-08-002', 'PATCH', { status: 'in_review' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('in_review');
    expect(res.body.article_id).toBe('art-2026-06-08-002');
  });

  test('updates sidecar metadata', async () => {
    const res = await makeRequest('/api/articles/art-2026-06-08-001', 'PATCH', {
      reviewer_notes: 'Updated reviewer notes',
      risks_warnings: 'Updated risk warnings',
      fact_source_review_passed: true
    });
    expect(res.status).toBe(200);
    expect(res.body.reviewer_notes).toBe('Updated reviewer notes');
    expect(res.body.risks_warnings).toBe('Updated risk warnings');
    expect(res.body.fact_source_review_passed).toBe(true);
  });

  test('returns 400 for invalid status', async () => {
    const res = await makeRequest('/api/articles/art-2026-06-08-001', 'PATCH', { status: 'invalid_status' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toBeDefined();
    expect(res.body.errors[0]).toContain('Invalid status');
  });

  test('returns 404 for non-existent article', async () => {
    const res = await makeRequest('/api/articles/art-nonexistent', 'PATCH', { status: 'approved' });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Article not found');
  });
});

describe('Sidecar merge behavior', () => {
  test('article detail includes sidecar data', async () => {
    const res = await makeRequest('/api/articles/art-2026-06-08-001');
    expect(res.status).toBe(200);
    expect(res.body.reviewer_notes).not.toBeNull();
    expect(typeof res.body.reviewer_notes).toBe('string');
  });

  test('article list includes sidecar data', async () => {
    const res = await makeRequest('/api/articles');
    expect(res.status).toBe(200);
    const art001 = res.body.find((a: Article) => a.article_id === 'art-2026-06-08-001');
    expect(art001.reviewer_notes).not.toBeNull();
  });
});