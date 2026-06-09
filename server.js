import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Parse command line arguments for port
const args = process.argv.slice(2);
let portFlag = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--port' || args[i] === '-p') {
    portFlag = args[i + 1];
    i++;
  }
}
const PORT = portFlag || process.env.PORT || 0; // default to 0 (any available)
const OUTPUT_DIR = path.join(__dirname, '..', 'output');
const STATIC_DIR = __dirname;
const DIST_DIR = path.join(__dirname, 'dist');
const SIDECAR_DIR = path.join(__dirname, '..', 'reviews');

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.md': 'text/markdown',
  '.ts': 'application/javascript',
  '.tsx': 'application/javascript',
  '.jsx': 'application/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function parseReport(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const filename = path.basename(filePath);
  
  const dateMatch = filename.match(/(\d{4}-\d{2}-\d{2})/);
  const date = dateMatch ? dateMatch[1] : null;
  
  const sections = {};
  const sectionRegex = /^## (\d+)\. (.+)$/gm;
  let match;
  while ((match = sectionRegex.exec(content)) !== null) {
    const sectionNum = match[1];
    const sectionTitle = match[2];
    sections[sectionNum] = sectionTitle;
  }
  
  const itemsMatch = content.match(/\*\*Total Items\*\*:\s*(\d+)/);
  const totalItems = itemsMatch ? parseInt(itemsMatch[1]) : 0;
  
  let status = 'draft';
  if (content.includes('Status: approved')) status = 'approved';
  else if (content.includes('Status: needs_review')) status = 'needs_review';
  else if (content.includes('Status: archived')) status = 'archived';
  
  const categories = [
    'Top Scandals',
    'Positive Milei-Related News',
    'Negative Kirchnerism-Related News',
    'Items Worth Investigating',
    'Weak or Uncertain Items',
    'Decisions Needed',
    'Recommended Next Action'
  ];
  
  return {
    filename,
    date,
    title: `Daily Summary — ${date || 'Unknown Date'}`,
    totalItems,
    status,
    sections: Object.values(sections),
    categories,
    preview: content.substring(0, 200) + '...'
  };
}

function getAllReports() {
  const files = fs.readdirSync(OUTPUT_DIR)
    .filter(f => f.startsWith('daily-summary-') && f.endsWith('.md'));
  
  return files
    .map(f => parseReport(path.join(OUTPUT_DIR, f)))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function getReportContent(filename) {
  const filePath = path.join(OUTPUT_DIR, filename);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf-8');
}

function readArticlesFromJSONL() {
  const articlesPath = path.join(OUTPUT_DIR, 'articles.jsonl');
  if (!fs.existsSync(articlesPath)) return [];
  
  const content = fs.readFileSync(articlesPath, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim());
  const articles = [];
  
  for (const line of lines) {
    try {
      const article = JSON.parse(line);
      articles.push(article);
    } catch (e) {
      console.error('Failed to parse article line:', e.message);
    }
  }
  
  return articles;
}

function readSidecar(articleId) {
  const sidecarPath = path.join(SIDECAR_DIR, `${articleId}.json`);
  if (!fs.existsSync(sidecarPath)) return null;
  
  try {
    const content = fs.readFileSync(sidecarPath, 'utf-8');
    return JSON.parse(content);
  } catch (e) {
    console.error('Failed to read sidecar:', e.message);
    return null;
  }
}

function writeSidecar(articleId, data) {
  if (!fs.existsSync(SIDECAR_DIR)) {
    fs.mkdirSync(SIDECAR_DIR, { recursive: true });
  }
  
  const sidecarPath = path.join(SIDECAR_DIR, `${articleId}.json`);
  fs.writeFileSync(sidecarPath, JSON.stringify(data, null, 2));
}

const VALID_STATUS_TRANSITIONS = {
  draft: ['in_review', 'needs_corrections'],
  in_review: ['approved', 'rejected', 'needs_corrections'],
  needs_corrections: ['in_review', 'draft'],
  approved: ['archived'],
  rejected: ['draft'],
  archived: []
};

function getComments(articleId) {
  const sidecar = readSidecar(articleId);
  return sidecar?.comments || [];
}

function addComment(articleId, comment) {
  const sidecar = readSidecar(articleId) || {};
  if (!sidecar.comments) {
    sidecar.comments = [];
  }
  
  const newComment = {
    id: `comment-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    article_id: articleId,
    author: comment.author || 'anonymous',
    content: comment.content,
    section: comment.section || null,
    source_ref: comment.source_ref || null,
    parent_id: comment.parent_id || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  
  sidecar.comments.push(newComment);
  sidecar.updated_at = new Date().toISOString();
  writeSidecar(articleId, sidecar);
  
  return newComment;
}

function updateComment(articleId, commentId, updates) {
  const sidecar = readSidecar(articleId);
  if (!sidecar?.comments) return null;
  
  const commentIndex = sidecar.comments.findIndex(c => c.id === commentId);
  if (commentIndex === -1) return null;
  
  const allowedFields = ['content', 'section', 'source_ref'];
  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      sidecar.comments[commentIndex][field] = updates[field];
    }
  }
  sidecar.comments[commentIndex].updated_at = new Date().toISOString();
  
  sidecar.updated_at = new Date().toISOString();
  writeSidecar(articleId, sidecar);
  
  return sidecar.comments[commentIndex];
}

function deleteComment(articleId, commentId) {
  const sidecar = readSidecar(articleId);
  if (!sidecar?.comments) return false;
  
  const commentIndex = sidecar.comments.findIndex(c => c.id === commentId);
  if (commentIndex === -1) return false;
  
  sidecar.comments.splice(commentIndex, 1);
  sidecar.updated_at = new Date().toISOString();
  writeSidecar(articleId, sidecar);
  
  return true;
}

function getCommentsTree(articleId) {
  const comments = getComments(articleId);
  const commentMap = new Map();
  const roots = [];
  
  comments.forEach(comment => {
    commentMap.set(comment.id, { ...comment, replies: [] });
  });
  
  comments.forEach(comment => {
    const node = commentMap.get(comment.id);
    if (comment.parent_id && commentMap.has(comment.parent_id)) {
      commentMap.get(comment.parent_id).replies.push(node);
    } else {
      roots.push(node);
    }
  });
  
  return roots;
}

function canTransitionStatus(from, to) {
  return VALID_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

function getReviewHistory(articleId) {
  const sidecar = readSidecar(articleId);
  return sidecar?.review_history || [];
}

function addReviewHistoryEntry(articleId, entry) {
  const sidecar = readSidecar(articleId) || {};
  if (!sidecar.review_history) {
    sidecar.review_history = [];
  }
  sidecar.review_history.push({
    ...entry,
    timestamp: new Date().toISOString()
  });
  sidecar.updated_at = new Date().toISOString();
  writeSidecar(articleId, sidecar);
  return sidecar.review_history;
}

function validateReviewAction(body) {
  const validActions = ['submit_for_review', 'approve', 'reject', 'request_changes', 'section_approve'];
  const errors = [];
  
  if (!body.action || !validActions.includes(body.action)) {
    errors.push(`Invalid action: ${body.action}. Must be one of: ${validActions.join(', ')}`);
  }
  
  if (body.action === 'section_approve') {
    if (!body.section || typeof body.section !== 'string') {
      errors.push('section_approve requires a section string');
    }
  }
  
  if (body.notes !== undefined && typeof body.notes !== 'string') {
    errors.push('notes must be a string');
  }
  
  if (body.reviewer !== undefined && typeof body.reviewer !== 'string') {
    errors.push('reviewer must be a string');
  }
  
  return errors;
}

function getArticleWithReview(article) {
  const sidecar = readSidecar(article.article_id);
  if (!sidecar) return { ...article };
  return {
    ...article,
    reviewer_notes: sidecar.reviewer_notes ?? article.reviewer_notes,
    risks_warnings: sidecar.risks_warnings ?? article.risks_warnings,
    fact_source_review_passed: sidecar.fact_source_review_passed ?? article.fact_source_review_passed,
  };
}

function filterArticles(articles, query) {
  let filtered = [...articles];
  
  if (query.article_type) {
    filtered = filtered.filter(a => a.article_type === query.article_type);
  }
  
  if (query.status) {
    filtered = filtered.filter(a => a.status === query.status);
  }
  
  if (query.report_date) {
    filtered = filtered.filter(a => a.report_date === query.report_date);
  }
  
  if (query.category) {
    filtered = filtered.filter(a => a.category === query.category);
  }
  
  return filtered;
}

function validateArticleUpdate(body) {
  const validStatuses = ['draft', 'needs_corrections', 'in_review', 'needs_review', 'approved', 'rejected', 'archived'];
  const errors = [];
  
  if (body.status && !validStatuses.includes(body.status)) {
    errors.push(`Invalid status: ${body.status}. Must be one of: ${validStatuses.join(', ')}`);
  }
  
  if (body.reviewer_notes !== undefined && typeof body.reviewer_notes !== 'string') {
    errors.push('reviewer_notes must be a string');
  }
  
  if (body.risks_warnings !== undefined && typeof body.risks_warnings !== 'string') {
    errors.push('risks_warnings must be a string');
  }
  
  if (body.fact_source_review_passed !== undefined && typeof body.fact_source_review_passed !== 'boolean') {
    errors.push('fact_source_review_passed must be a boolean');
  }
  
  return errors;
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }
  
  if (req.url === '/api/reports') {
    const reports = getAllReports();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(reports));
    return;
  }
  
  if (req.url.startsWith('/api/reports/')) {
    const filename = req.url.split('/api/reports/')[1];
    const content = getReportContent(filename);
    if (!content) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Report not found' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ filename, content }));
    return;
  }
  
  if (req.url.startsWith('/api/articles') && req.method === 'GET') {
    const urlObj = new URL(req.url, `http://localhost:${PORT}`);
    if (urlObj.pathname === '/api/articles') {
      const articles = readArticlesFromJSONL();
      const query = Object.fromEntries(urlObj.searchParams);
      const filtered = filterArticles(articles, query);
      const articlesWithReview = filtered.map(getArticleWithReview);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(articlesWithReview));
      return;
    }
  }
  
  if (req.url.match(/^\/api\/articles\/[^/]+\/comments$/) && req.method === 'GET') {
    const articleId = req.url.split('/api/articles/')[1].split('/comments')[0];
    const comments = getComments(articleId);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(comments));
    return;
  }
  
  if (req.url.match(/^\/api\/articles\/[^/]+\/comments\/tree$/) && req.method === 'GET') {
    const articleId = req.url.split('/api/articles/')[1].split('/comments/tree')[0];
    const commentsTree = getCommentsTree(articleId);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(commentsTree));
    return;
  }
  
  if (req.url.match(/^\/api\/articles\/[^/]+\/comments$/) && req.method === 'POST') {
    const articleId = req.url.split('/api/articles/')[1].split('/comments')[0];
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const commentData = JSON.parse(body);
        
        if (!commentData.content || typeof commentData.content !== 'string' || !commentData.content.trim()) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'content is required and must be a non-empty string' }));
          return;
        }
        
        if (commentData.parent_id) {
          const existingComments = getComments(articleId);
          const parentExists = existingComments.some(c => c.id === commentData.parent_id);
          if (!parentExists) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'parent_id references a non-existent comment' }));
            return;
          }
        }
        
        const newComment = addComment(articleId, commentData);
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(newComment));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to add comment' }));
      }
    });
    return;
  }
  
  if (req.url.match(/^\/api\/articles\/[^/]+\/comments\/[^/]+$/) && req.method === 'PATCH') {
    const parts = req.url.split('/api/articles/')[1].split('/comments/');
    const articleId = parts[0];
    const commentId = parts[1];
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const updates = JSON.parse(body);
        const updated = updateComment(articleId, commentId, updates);
        if (!updated) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Comment not found' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(updated));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to update comment' }));
      }
    });
    return;
  }
  
  if (req.url.match(/^\/api\/articles\/[^/]+\/comments\/[^/]+$/) && req.method === 'DELETE') {
    const parts = req.url.split('/api/articles/')[1].split('/comments/');
    const articleId = parts[0];
    const commentId = parts[1];
    const deleted = deleteComment(articleId, commentId);
    if (!deleted) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Comment not found' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return;
  }
  
  if (req.url.match(/^\/api\/articles\/[^/]+\/reviews$/) && req.method === 'GET') {
    const articleId = req.url.split('/api/articles/')[1].split('/reviews')[0];
    const history = getReviewHistory(articleId);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(history));
    return;
  }
  
  if (req.url.startsWith('/api/articles/') && req.method === 'GET') {
    const articleId = req.url.split('/api/articles/')[1];
    const articles = readArticlesFromJSONL();
    const article = articles.find(a => a.article_id === articleId);
    if (!article) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Article not found' }));
      return;
    }
    const articleWithReview = getArticleWithReview(article);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(articleWithReview));
    return;
  }
  
  if (req.url.startsWith('/api/articles/') && req.method === 'PATCH') {
    const articleId = req.url.split('/api/articles/')[1];
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const updateData = JSON.parse(body);
        const validationErrors = validateArticleUpdate(updateData);
        if (validationErrors.length > 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ errors: validationErrors }));
          return;
        }
        
        const articles = readArticlesFromJSONL();
        const articleIndex = articles.findIndex(a => a.article_id === articleId);
        if (articleIndex === -1) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Article not found' }));
          return;
        }
        
        if (updateData.status) {
          const currentStatus = articles[articleIndex].status;
          if (!canTransitionStatus(currentStatus, updateData.status)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
              error: `Invalid status transition from '${currentStatus}' to '${updateData.status}'`,
              allowedTransitions: VALID_STATUS_TRANSITIONS[currentStatus] || []
            }));
            return;
          }
          articles[articleIndex].status = updateData.status;
          articles[articleIndex].updated_at = new Date().toISOString();
          
          const updatedContent = articles.map(a => JSON.stringify(a)).join('\n');
          fs.writeFileSync(path.join(OUTPUT_DIR, 'articles.jsonl'), updatedContent);
        }
        
        const sidecarData = readSidecar(articleId) || {};
        if (updateData.reviewer_notes !== undefined) {
          sidecarData.reviewer_notes = updateData.reviewer_notes;
        }
        if (updateData.risks_warnings !== undefined) {
          sidecarData.risks_warnings = updateData.risks_warnings;
        }
        if (updateData.fact_source_review_passed !== undefined) {
          sidecarData.fact_source_review_passed = updateData.fact_source_review_passed;
        }
        sidecarData.updated_at = new Date().toISOString();
        writeSidecar(articleId, sidecarData);
        
        const updatedArticle = getArticleWithReview(articles[articleIndex]);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(updatedArticle));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to update article' }));
      }
    });
    return;
  }
  
  if (req.url.match(/^\/api\/articles\/[^/]+\/review$/) && req.method === 'POST') {
    const articleId = req.url.split('/api/articles/')[1].split('/review')[0];
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const reviewData = JSON.parse(body);
        const validationErrors = validateReviewAction(reviewData);
        if (validationErrors.length > 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ errors: validationErrors }));
          return;
        }
        
        const articles = readArticlesFromJSONL();
        const articleIndex = articles.findIndex(a => a.article_id === articleId);
        if (articleIndex === -1) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Article not found' }));
          return;
        }
        
        const article = articles[articleIndex];
        const originalStatus = article.status;
        let newStatus = article.status;
        const action = reviewData.action;
        
        if (action === 'submit_for_review') {
          if (!canTransitionStatus(article.status, 'in_review')) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
              error: `Cannot submit for review from status '${article.status}'`,
              allowedTransitions: VALID_STATUS_TRANSITIONS[article.status] || []
            }));
            return;
          }
          newStatus = 'in_review';
        } else if (action === 'approve') {
          if (!canTransitionStatus(article.status, 'approved')) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
              error: `Cannot approve from status '${article.status}'`,
              allowedTransitions: VALID_STATUS_TRANSITIONS[article.status] || []
            }));
            return;
          }
          newStatus = 'approved';
        } else if (action === 'reject') {
          if (!canTransitionStatus(article.status, 'rejected')) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
              error: `Cannot reject from status '${article.status}'`,
              allowedTransitions: VALID_STATUS_TRANSITIONS[article.status] || []
            }));
            return;
          }
          newStatus = 'rejected';
        } else if (action === 'request_changes') {
          if (!canTransitionStatus(article.status, 'needs_corrections')) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
              error: `Cannot request changes from status '${article.status}'`,
              allowedTransitions: VALID_STATUS_TRANSITIONS[article.status] || []
            }));
            return;
          }
          newStatus = 'needs_corrections';
        }
        
        if (newStatus !== article.status) {
          articles[articleIndex].status = newStatus;
          articles[articleIndex].updated_at = new Date().toISOString();
          
          const updatedContent = articles.map(a => JSON.stringify(a)).join('\n');
          fs.writeFileSync(path.join(OUTPUT_DIR, 'articles.jsonl'), updatedContent);
        }
        
        if (reviewData.notes) {
          const sidecarData = readSidecar(articleId) || {};
          sidecarData.reviewer_notes = reviewData.notes;
          sidecarData.updated_at = new Date().toISOString();
          writeSidecar(articleId, sidecarData);
        }
        
        const historyEntry = {
          action,
          from_status: originalStatus,
          to_status: newStatus,
          reviewer: reviewData.reviewer || 'anonymous',
          notes: reviewData.notes || '',
          section: reviewData.section || null
        };
        const history = addReviewHistoryEntry(articleId, historyEntry);
        
        const updatedArticle = getArticleWithReview(articles[articleIndex]);
        updatedArticle.review_history = history;
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(updatedArticle));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to submit review' }));
      }
    });
    return;
  }
  
  // Check if dist directory exists (production build)
  if (fs.existsSync(DIST_DIR)) {
    let filePath = req.url === '/' ? '/index.html' : req.url;
    
    // Remove query strings
    filePath = filePath.split('?')[0];
    
    const fullPath = path.join(DIST_DIR, filePath);
    const ext = path.extname(fullPath);
    const contentType = MIME_TYPES[ext] || 'text/plain';
    
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      const content = fs.readFileSync(fullPath);
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    } else {
      // SPA fallback: serve index.html for all non-API routes
      const indexPath = path.join(DIST_DIR, 'index.html');
      if (fs.existsSync(indexPath)) {
        const content = fs.readFileSync(indexPath);
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(content);
      } else {
        res.writeHead(404);
        res.end('Not Found');
      }
    }
    return;
  }
  
  // Fallback to static directory (development)
  let filePath = req.url === '/' ? '/index.html' : req.url;
  filePath = path.join(STATIC_DIR, filePath);
  
  const ext = path.extname(filePath);
  const contentType = MIME_TYPES[ext] || 'text/plain';
  
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

server.listen(PORT, () => {
  const actualPort = server.address().port;
  console.log(`Reports Dashboard running at http://localhost:${actualPort}`);
  console.log(`API: http://localhost:${actualPort}/api/reports`);
  console.log(`Article API: http://localhost:${actualPort}/api/articles`);
});

export default server;