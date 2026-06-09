import http from 'http';
import fs from 'fs';
import path from 'path';
import { Report, Article, Comment, CommentWithReplies, ReviewHistoryEntry, Sidecar, ReviewAction, ArticleUpdate } from './types';

const PORT = process.env.PORT || 3000;
const OUTPUT_DIR = process.env.OUTPUT_DIR || path.join(__dirname, '..', '..', 'output');
const STATIC_DIR = path.join(__dirname, '..');
const SIDECAR_DIR = process.env.REVIEWS_DIR || path.join(__dirname, '..', '..', 'reviews');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.md': 'text/markdown'
};

const VALID_STATUS_TRANSITIONS: Record<string, string[]> = {
  draft: ['in_review', 'needs_corrections'],
  in_review: ['approved', 'rejected', 'needs_corrections'],
  needs_corrections: ['in_review', 'draft'],
  approved: ['archived'],
  rejected: ['draft'],
  archived: []
};

function parseReport(filePath: string): Report {
  const content = fs.readFileSync(filePath, 'utf-8');
  const filename = path.basename(filePath);
  const dateMatch = filename.match(/(\d{4}-\d{2}-\d{2})/);
  const date = dateMatch ? dateMatch[1] : null;
  const sections: Record<string, string> = {};
  const sectionRegex = /^## (\d+)\. (.+)$/gm;
  let match;
  while ((match = sectionRegex.exec(content)) !== null) {
    sections[match[1]] = match[2];
  }
  const itemsMatch = content.match(/\*\*Total Items\*\*:\s*(\d+)/);
  const totalItems = itemsMatch ? parseInt(itemsMatch[1]) : 0;
  let status = 'draft';
  if (content.includes('Status: approved')) status = 'approved';
  else if (content.includes('Status: needs_review')) status = 'needs_review';
  else if (content.includes('Status: archived')) status = 'archived';
  return {
    filename, date, title: `Daily Summary — ${date || 'Unknown Date'}`, totalItems, status,
    sections: Object.values(sections),
    categories: ['Top Scandals', 'Positive Milei-Related News', 'Negative Kirchnerism-Related News',
      'Items Worth Investigating', 'Weak or Uncertain Items', 'Decisions Needed', 'Recommended Next Action'],
    preview: content.substring(0, 200) + '...'
  };
}

function getAllReports(): Report[] {
  if (!fs.existsSync(OUTPUT_DIR)) return [];
  return fs.readdirSync(OUTPUT_DIR)
    .filter(f => f.startsWith('daily-summary-') && f.endsWith('.md'))
    .map(f => parseReport(path.join(OUTPUT_DIR, f)))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function getReportContent(filename: string): string | null {
  const filePath = path.join(OUTPUT_DIR, filename);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf-8');
}

function readArticlesFromJSONL(): Article[] {
  const articlesPath = path.join(OUTPUT_DIR, 'articles.jsonl');
  if (!fs.existsSync(articlesPath)) return [];
  const content = fs.readFileSync(articlesPath, 'utf-8');
  return content.split('\n').filter(line => line.trim()).reduce<Article[]>((acc, line) => {
    try { acc.push(JSON.parse(line)); } catch (e) { console.error('Failed to parse article line:', (e as Error).message); }
    return acc;
  }, []);
}

function readSidecar(articleId: string): Sidecar | null {
  const sidecarPath = path.join(SIDECAR_DIR, `${articleId}.json`);
  if (!fs.existsSync(sidecarPath)) return null;
  try { return JSON.parse(fs.readFileSync(sidecarPath, 'utf-8')); }
  catch (e) { console.error('Failed to read sidecar:', (e as Error).message); return null; }
}

function writeSidecar(articleId: string, data: Sidecar): void {
  if (!fs.existsSync(SIDECAR_DIR)) fs.mkdirSync(SIDECAR_DIR, { recursive: true });
  fs.writeFileSync(path.join(SIDECAR_DIR, `${articleId}.json`), JSON.stringify(data, null, 2));
}

function getComments(articleId: string): Comment[] {
  return readSidecar(articleId)?.comments || [];
}

function addComment(articleId: string, comment: Partial<Comment>): Comment {
  const sidecar = readSidecar(articleId) || {};
  if (!sidecar.comments) sidecar.comments = [];
  const newComment: Comment = {
    id: `comment-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    article_id: articleId, author: comment.author || 'anonymous', content: comment.content || '',
    section: comment.section || null, source_ref: comment.source_ref || null,
    parent_id: comment.parent_id || null, created_at: new Date().toISOString(), updated_at: new Date().toISOString()
  };
  sidecar.comments.push(newComment);
  sidecar.updated_at = new Date().toISOString();
  writeSidecar(articleId, sidecar);
  return newComment;
}

function updateComment(articleId: string, commentId: string, updates: Partial<Comment>): Comment | null {
  const sidecar = readSidecar(articleId);
  if (!sidecar?.comments) return null;
  const idx = sidecar.comments.findIndex(c => c.id === commentId);
  if (idx === -1) return null;
  for (const field of ['content', 'section', 'source_ref'] as const) {
    if (updates[field] !== undefined) (sidecar.comments[idx] as any)[field] = updates[field];
  }
  sidecar.comments[idx].updated_at = new Date().toISOString();
  sidecar.updated_at = new Date().toISOString();
  writeSidecar(articleId, sidecar);
  return sidecar.comments[idx];
}

function deleteComment(articleId: string, commentId: string): boolean {
  const sidecar = readSidecar(articleId);
  if (!sidecar?.comments) return false;
  const idx = sidecar.comments.findIndex(c => c.id === commentId);
  if (idx === -1) return false;
  sidecar.comments.splice(idx, 1);
  sidecar.updated_at = new Date().toISOString();
  writeSidecar(articleId, sidecar);
  return true;
}

function getCommentsTree(articleId: string): CommentWithReplies[] {
  const comments = getComments(articleId);
  const map = new Map<string, CommentWithReplies>();
  const roots: CommentWithReplies[] = [];
  comments.forEach(c => map.set(c.id, { ...c, replies: [] }));
  comments.forEach(c => {
    const node = map.get(c.id)!;
    if (c.parent_id && map.has(c.parent_id)) map.get(c.parent_id)!.replies.push(node);
    else roots.push(node);
  });
  return roots;
}

function canTransitionStatus(from: string, to: string): boolean {
  return VALID_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

function getReviewHistory(articleId: string): ReviewHistoryEntry[] {
  return readSidecar(articleId)?.review_history || [];
}

function addReviewHistoryEntry(articleId: string, entry: ReviewHistoryEntry): ReviewHistoryEntry[] {
  const sidecar = readSidecar(articleId) || {};
  if (!sidecar.review_history) sidecar.review_history = [];
  sidecar.review_history.push({ ...entry, timestamp: new Date().toISOString() });
  sidecar.updated_at = new Date().toISOString();
  writeSidecar(articleId, sidecar);
  return sidecar.review_history;
}

function validateReviewAction(body: ReviewAction): string[] {
  const validActions = ['submit_for_review', 'approve', 'reject', 'request_changes', 'section_approve'];
  const errors: string[] = [];
  if (!body.action || !validActions.includes(body.action)) errors.push(`Invalid action: ${body.action}. Must be one of: ${validActions.join(', ')}`);
  if (body.action === 'section_approve' && (!body.section || typeof body.section !== 'string')) errors.push('section_approve requires a section string');
  if (body.notes !== undefined && typeof body.notes !== 'string') errors.push('notes must be a string');
  if (body.reviewer !== undefined && typeof body.reviewer !== 'string') errors.push('reviewer must be a string');
  return errors;
}

function getArticleWithReview(article: Article): Article {
  const sidecar = readSidecar(article.article_id);
  if (!sidecar) return { ...article };
  return {
    ...article,
    reviewer_notes: sidecar.reviewer_notes ?? article.reviewer_notes,
    risks_warnings: sidecar.risks_warnings ?? article.risks_warnings,
    fact_source_review_passed: sidecar.fact_source_review_passed ?? article.fact_source_review_passed,
  };
}

function filterArticles(articles: Article[], query: Record<string, string>): Article[] {
  let filtered = [...articles];
  if (query.article_type) filtered = filtered.filter(a => a.article_type === query.article_type);
  if (query.status) filtered = filtered.filter(a => a.status === query.status);
  if (query.report_date) filtered = filtered.filter(a => a.report_date === query.report_date);
  if (query.category) filtered = filtered.filter(a => a.category === query.category);
  return filtered;
}

function validateArticleUpdate(body: ArticleUpdate): string[] {
  const validStatuses = ['draft', 'needs_corrections', 'in_review', 'needs_review', 'approved', 'rejected', 'archived'];
  const errors: string[] = [];
  if (body.status && !validStatuses.includes(body.status)) errors.push(`Invalid status: ${body.status}. Must be one of: ${validStatuses.join(', ')}`);
  if (body.reviewer_notes !== undefined && typeof body.reviewer_notes !== 'string') errors.push('reviewer_notes must be a string');
  if (body.risks_warnings !== undefined && typeof body.risks_warnings !== 'string') errors.push('risks_warnings must be a string');
  if (body.fact_source_review_passed !== undefined && typeof body.fact_source_review_passed !== 'boolean') errors.push('fact_source_review_passed must be a boolean');
  return errors;
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk: Buffer) => { body += chunk; });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }

  try {
    if (req.url === '/api/reports') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(getAllReports()));
      return;
    }

    if (req.url?.startsWith('/api/reports/')) {
      const filename = req.url.split('/api/reports/')[1];
      const content = getReportContent(filename);
      if (!content) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Report not found' })); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ filename, content })); return;
    }

    if (req.url?.startsWith('/api/articles') && req.method === 'GET') {
      const urlObj = new URL(req.url, `http://localhost:${PORT}`);
      if (urlObj.pathname === '/api/articles') {
        const articles = readArticlesFromJSONL();
        const filtered = filterArticles(articles, Object.fromEntries(urlObj.searchParams));
        res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(filtered.map(getArticleWithReview))); return;
      }
    }

    if (req.url?.match(/^\/api\/articles\/[^/]+\/comments\/tree$/) && req.method === 'GET') {
      const articleId = req.url.split('/api/articles/')[1].split('/comments/tree')[0];
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(getCommentsTree(articleId))); return;
    }

    if (req.url?.match(/^\/api\/articles\/[^/]+\/comments$/) && req.method === 'GET') {
      const articleId = req.url.split('/api/articles/')[1].split('/comments')[0];
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(getComments(articleId))); return;
    }

    if (req.url?.match(/^\/api\/articles\/[^/]+\/comments$/) && req.method === 'POST') {
      const articleId = req.url.split('/api/articles/')[1].split('/comments')[0];
      const commentData = JSON.parse(await readBody(req));
      if (!commentData.content || typeof commentData.content !== 'string' || !commentData.content.trim()) {
        res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'content is required and must be a non-empty string' })); return;
      }
      if (commentData.parent_id) {
        if (!getComments(articleId).some(c => c.id === commentData.parent_id)) {
          res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'parent_id references a non-existent comment' })); return;
        }
      }
      res.writeHead(201, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(addComment(articleId, commentData))); return;
    }

    if (req.url?.match(/^\/api\/articles\/[^/]+\/comments\/[^/]+$/) && req.method === 'PATCH') {
      const parts = req.url.split('/api/articles/')[1].split('/comments/');
      const updated = updateComment(parts[0], parts[1], JSON.parse(await readBody(req)));
      if (!updated) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Comment not found' })); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(updated)); return;
    }

    if (req.url?.match(/^\/api\/articles\/[^/]+\/comments\/[^/]+$/) && req.method === 'DELETE') {
      const parts = req.url.split('/api/articles/')[1].split('/comments/');
      if (!deleteComment(parts[0], parts[1])) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Comment not found' })); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: true })); return;
    }

    if (req.url?.match(/^\/api\/articles\/[^/]+\/reviews$/) && req.method === 'GET') {
      const articleId = req.url.split('/api/articles/')[1].split('/reviews')[0];
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(getReviewHistory(articleId))); return;
    }

    if (req.url?.match(/^\/api\/articles\/[^/]+\/review$/) && req.method === 'POST') {
      const articleId = req.url.split('/api/articles/')[1].split('/review')[0];
      const reviewData: ReviewAction = JSON.parse(await readBody(req));
      const validationErrors = validateReviewAction(reviewData);
      if (validationErrors.length > 0) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ errors: validationErrors })); return; }

      const articles = readArticlesFromJSONL();
      const idx = articles.findIndex(a => a.article_id === articleId);
      if (idx === -1) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Article not found' })); return; }

      const article = articles[idx];
      const originalStatus = article.status;
      let newStatus = article.status;

      const transitions: Record<string, string> = { submit_for_review: 'in_review', approve: 'approved', reject: 'rejected', request_changes: 'needs_corrections' };
      if (transitions[reviewData.action]) {
        if (!canTransitionStatus(article.status, transitions[reviewData.action])) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `Cannot ${reviewData.action.replace(/_/g, ' ')} from status '${article.status}'`, allowedTransitions: VALID_STATUS_TRANSITIONS[article.status] || [] }));
          return;
        }
        newStatus = transitions[reviewData.action];
      }

      if (newStatus !== article.status) {
        articles[idx].status = newStatus;
        articles[idx].updated_at = new Date().toISOString();
        fs.writeFileSync(path.join(OUTPUT_DIR, 'articles.jsonl'), articles.map(a => JSON.stringify(a)).join('\n'));
      }

      if (reviewData.notes) {
        const sidecarData = readSidecar(articleId) || {} as Sidecar;
        sidecarData.reviewer_notes = reviewData.notes;
        sidecarData.updated_at = new Date().toISOString();
        writeSidecar(articleId, sidecarData);
      }

      const historyEntry: ReviewHistoryEntry = {
        action: reviewData.action, from_status: originalStatus, to_status: newStatus,
        reviewer: reviewData.reviewer || 'anonymous', notes: reviewData.notes || '', section: reviewData.section || null
      };
      const history = addReviewHistoryEntry(articleId, historyEntry);
      const updatedArticle = getArticleWithReview(articles[idx]);
      updatedArticle.review_history = history;
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(updatedArticle)); return;
    }

    if (req.url?.startsWith('/api/articles/') && req.method === 'GET') {
      const articleId = req.url.split('/api/articles/')[1];
      const articles = readArticlesFromJSONL();
      const article = articles.find(a => a.article_id === articleId);
      if (!article) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Article not found' })); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(getArticleWithReview(article))); return;
    }

    if (req.url?.startsWith('/api/articles/') && req.method === 'PATCH') {
      const articleId = req.url.split('/api/articles/')[1];
      const updateData: ArticleUpdate = JSON.parse(await readBody(req));
      const validationErrors = validateArticleUpdate(updateData);
      if (validationErrors.length > 0) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ errors: validationErrors })); return; }

      const articles = readArticlesFromJSONL();
      const idx = articles.findIndex(a => a.article_id === articleId);
      if (idx === -1) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Article not found' })); return; }

      if (updateData.status) {
        if (!canTransitionStatus(articles[idx].status, updateData.status)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `Invalid status transition from '${articles[idx].status}' to '${updateData.status}'`, allowedTransitions: VALID_STATUS_TRANSITIONS[articles[idx].status] || [] }));
          return;
        }
        articles[idx].status = updateData.status;
        articles[idx].updated_at = new Date().toISOString();
        fs.writeFileSync(path.join(OUTPUT_DIR, 'articles.jsonl'), articles.map(a => JSON.stringify(a)).join('\n'));
      }

      const sidecarData = readSidecar(articleId) || {} as Sidecar;
      if (updateData.reviewer_notes !== undefined) sidecarData.reviewer_notes = updateData.reviewer_notes;
      if (updateData.risks_warnings !== undefined) sidecarData.risks_warnings = updateData.risks_warnings;
      if (updateData.fact_source_review_passed !== undefined) sidecarData.fact_source_review_passed = updateData.fact_source_review_passed;
      sidecarData.updated_at = new Date().toISOString();
      writeSidecar(articleId, sidecarData);
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(getArticleWithReview(articles[idx]))); return;
    }

    let filePath = req.url === '/' ? '/index.html' : req.url || '';
    filePath = path.join(STATIC_DIR, filePath);
    const ext = path.extname(filePath);
    const contentType = MIME_TYPES[ext] || 'text/plain';
    if (fs.existsSync(filePath)) {
      res.writeHead(200, { 'Content-Type': contentType }); res.end(fs.readFileSync(filePath));
    } else {
      res.writeHead(404); res.end('Not Found');
    }
  } catch (e) {
    console.error('Server error:', e);
    res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Internal server error' }));
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Reports Dashboard running at http://localhost:${PORT}`);
    console.log(`API: http://localhost:${PORT}/api/reports`);
    console.log(`Article API: http://localhost:${PORT}/api/articles`);
  });
}

export default server;