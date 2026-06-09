/**
 * Unit Tests for Article API Endpoints
 * Tests for COLA-32: Article Review Dashboard - Phase 2: Backend API Extensions
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3001; // Use different port for testing
const BASE_URL = `http://localhost:${PORT}`;

// Test data
const TEST_ARTICLES = [
  {
    schema_version: "article-review/v0",
    article_id: "test-001",
    title: "Test Article 1",
    article_type: "news",
    status: "draft",
    body: "Test body 1",
    sources: ["https://example.com/1"],
    created_at: "2026-06-08T10:00:00Z",
    updated_at: "2026-06-08T10:00:00Z",
    report_date: "2026-06-08",
    category: "politics"
  },
  {
    schema_version: "article-review/v0",
    article_id: "test-002",
    title: "Test Article 2",
    article_type: "analysis",
    status: "approved",
    body: "Test body 2",
    sources: ["https://example.com/2"],
    created_at: "2026-06-08T11:00:00Z",
    updated_at: "2026-06-08T11:00:00Z",
    report_date: "2026-06-08",
    category: "economy"
  }
];

let server;
let passed = 0;
let failed = 0;

function startServer() {
  return new Promise((resolve, reject) => {
    // Create test articles.jsonl
    const articlesPath = path.join(__dirname, '..', 'output', 'articles.jsonl');
    const testContent = TEST_ARTICLES.map(a => JSON.stringify(a)).join('\n');
    fs.writeFileSync(articlesPath, testContent);
    
    // Start server
    server = require('./server.js');
    server.listen(PORT, () => {
      console.log(`Test server running on port ${PORT}`);
      setTimeout(resolve, 1000);
    });
  });
}

function stopServer() {
  return new Promise((resolve) => {
    if (server) {
      server.close(resolve);
    } else {
      resolve();
    }
  });
}

function makeRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: PORT,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      }
    };
    
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode,
            body: JSON.parse(data)
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            body: data
          });
        }
      });
    });
    
    req.on('error', reject);
    
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function test(name, fn) {
  try {
    await fn();
    console.log(`✓ ${name}`);
    passed++;
  } catch (error) {
    console.log(`✗ ${name}`);
    console.log(`  Error: ${error.message}`);
    failed++;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

async function runTests() {
  console.log('Running Article API Tests...\n');
  
  // Test 1: GET /api/articles returns all articles
  await test('GET /api/articles returns all articles', async () => {
    const response = await makeRequest('GET', '/api/articles');
    assert(response.status === 200, `Expected status 200, got ${response.status}`);
    assert(Array.isArray(response.body), 'Expected array response');
    assert(response.body.length === 2, `Expected 2 articles, got ${response.body.length}`);
  });
  
  // Test 2: GET /api/articles?article_type=analysis filters correctly
  await test('GET /api/articles?article_type=analysis filters correctly', async () => {
    const response = await makeRequest('GET', '/api/articles?article_type=analysis');
    assert(response.status === 200, `Expected status 200, got ${response.status}`);
    assert(response.body.length === 1, `Expected 1 article, got ${response.body.length}`);
    assert(response.body[0].article_type === 'analysis', 'Expected analysis article type');
  });
  
  // Test 3: GET /api/articles?status=approved filters correctly
  await test('GET /api/articles?status=approved filters correctly', async () => {
    const response = await makeRequest('GET', '/api/articles?status=approved');
    assert(response.status === 200, `Expected status 200, got ${response.status}`);
    assert(response.body.length === 1, `Expected 1 article, got ${response.body.length}`);
    assert(response.body[0].status === 'approved', 'Expected approved status');
  });
  
  // Test 4: GET /api/articles/:id returns article detail
  await test('GET /api/articles/:id returns article detail', async () => {
    const response = await makeRequest('GET', '/api/articles/test-001');
    assert(response.status === 200, `Expected status 200, got ${response.status}`);
    assert(response.body.article_id === 'test-001', 'Expected correct article_id');
    assert(response.body.title === 'Test Article 1', 'Expected correct title');
  });
  
  // Test 5: GET /api/articles/:id returns 404 for non-existent article
  await test('GET /api/articles/:id returns 404 for non-existent article', async () => {
    const response = await makeRequest('GET', '/api/articles/non-existent');
    assert(response.status === 404, `Expected status 404, got ${response.status}`);
    assert(response.body.error === 'Article not found', 'Expected error message');
  });
  
  // Test 6: PATCH /api/articles/:id updates article status
  await test('PATCH /api/articles/:id updates article status', async () => {
    const response = await makeRequest('PATCH', '/api/articles/test-001', {
      status: 'needs_review'
    });
    assert(response.status === 200, `Expected status 200, got ${response.status}`);
    assert(response.body.status === 'needs_review', 'Expected updated status');
  });
  
  // Test 7: PATCH /api/articles/:id returns 400 for invalid status
  await test('PATCH /api/articles/:id returns 400 for invalid status', async () => {
    const response = await makeRequest('PATCH', '/api/articles/test-001', {
      status: 'invalid_status'
    });
    assert(response.status === 400, `Expected status 400, got ${response.status}`);
    assert(response.body.errors && response.body.errors.length > 0, 'Expected validation errors');
  });
  
  // Test 8: PATCH /api/articles/:id returns 404 for non-existent article
  await test('PATCH /api/articles/:id returns 404 for non-existent article', async () => {
    const response = await makeRequest('PATCH', '/api/articles/non-existent', {
      status: 'approved'
    });
    assert(response.status === 404, `Expected status 404, got ${response.status}`);
    assert(response.body.error === 'Article not found', 'Expected error message');
  });
  
  console.log(`\nTest Results: ${passed} passed, ${failed} failed`);
  
  if (failed > 0) {
    process.exit(1);
  }
}

// Run tests
(async () => {
  try {
    await startServer();
    await runTests();
  } catch (error) {
    console.error('Test setup failed:', error);
    process.exit(1);
  } finally {
    await stopServer();
    // Clean up test data
    const articlesPath = path.join(__dirname, '..', 'output', 'articles.jsonl');
    if (fs.existsSync(articlesPath)) {
      fs.unlinkSync(articlesPath);
    }
  }
})();