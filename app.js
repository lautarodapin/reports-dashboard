document.addEventListener('DOMContentLoaded', () => {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const reportsView = document.getElementById('reports-view');
  const articlesView = document.getElementById('articles-view');
  
  const reportsListView = document.getElementById('reports-list-view');
  const reportsDetailView = document.getElementById('reports-detail-view');
  const reportsList = document.getElementById('reports-list');
  const reportDetail = document.getElementById('report-detail');
  const reportsBackBtn = document.getElementById('reports-back-btn');
  const categoryFilter = document.getElementById('category-filter');
  const statusFilter = document.getElementById('status-filter');
  
  const articlesListView = document.getElementById('articles-list-view');
  const articlesDetailView = document.getElementById('articles-detail-view');
  const articlesList = document.getElementById('articles-list');
  const articleDetail = document.getElementById('article-detail');
  const articlesBackBtn = document.getElementById('articles-back-btn');
  const articleTypeFilter = document.getElementById('article-type-filter');
  const articleStatusFilter = document.getElementById('article-status-filter');
  const articleCategoryFilter = document.getElementById('article-category-filter');
  const articleSearch = document.getElementById('article-search');
  const reportDateFilter = document.getElementById('report-date-filter');
  
  let allReports = [];
  let allArticles = [];
  
  // Tab Navigation
  function switchView(viewName) {
    tabBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    
    if (viewName === 'reports') {
      reportsView.classList.remove('hidden');
      articlesView.classList.add('hidden');
    } else {
      reportsView.classList.add('hidden');
      articlesView.classList.remove('hidden');
      loadArticles();
    }
  }
  
  // Reports Functions
  async function loadReports() {
    try {
      const response = await fetch('/api/reports');
      allReports = await response.json();
      renderReports(allReports);
    } catch (error) {
      console.error('Error loading reports:', error);
      reportsList.innerHTML = '<p>Error loading reports. Please try again.</p>';
    }
  }
  
  function renderReports(reports) {
    if (reports.length === 0) {
      reportsList.innerHTML = '<p>No reports found.</p>';
      return;
    }
    
    reportsList.innerHTML = reports.map(report => `
      <div class="report-card ${report.status}" data-filename="${report.filename}">
        <h3>${report.title}</h3>
        <div class="report-meta">
          <span>📅 ${report.date || 'Unknown date'}</span>
          <span>📰 ${report.totalItems} items</span>
          <span class="status-badge ${report.status}">${report.status.replace('_', ' ')}</span>
        </div>
        <p class="report-preview">${report.preview}</p>
      </div>
    `).join('');
    
    document.querySelectorAll('.report-card').forEach(card => {
      card.addEventListener('click', () => {
        const filename = card.dataset.filename;
        loadReportDetail(filename);
      });
    });
  }
  
  async function loadReportDetail(filename) {
    try {
      const response = await fetch(`/api/reports/${filename}`);
      const data = await response.json();
      
      const content = parseMarkdown(data.content);
      
      reportDetail.innerHTML = `
        <h2>${filename.replace('daily-summary-', 'Daily Summary — ').replace('.md', '')}</h2>
        ${content}
      `;
      
      reportsListView.classList.add('hidden');
      reportsDetailView.classList.remove('hidden');
    } catch (error) {
      console.error('Error loading report:', error);
      reportDetail.innerHTML = '<p>Error loading report.</p>';
    }
  }
  
  function parseMarkdown(md) {
    let html = md
      .replace(/^### (.*$)/gm, '<h3>$1</h3>')
      .replace(/^## (.*$)/gm, '<h2>$1</h2>')
      .replace(/^# (.*$)/gm, '<h1>$1</h1>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/- \*\*Source\*\*: (.+?)(?:\n|$)/gm, '<li><span class="source-link">Source: $1</span></li>')
      .replace(/- \*\*Date\*\*: (.+?)(?:\n|$)/gm, '<li>Date: $1</li>')
      .replace(/- \*\*Summary\*\*: (.+?)(?:\n|$)/gm, '<li>Summary: $1</li>')
      .replace(/- \*\*Why it matters\*\*: (.+?)(?:\n|$)/gm, '<li><em>Why it matters: $1</em></li>')
      .replace(/- \*\*Confidence\*\*: (.+?)(?:\n|$)/gm, '<li>Confidence: $1</li>')
      .replace(/^---$/gm, '<hr>')
      .replace(/^- (.+?)(?:\n|$)/gm, '<li>$1</li>')
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br>');
    
    if (!html.startsWith('<')) {
      html = '<p>' + html + '</p>';
    }
    
    html = html.replace(/(<li>.*?<\/li>)+/gs, match => '<ul>' + match + '</ul>');
    html = html.replace(/(All items collected from approved RSS sources.*?)(?=\n|$)/gs, 
      '<div class="factual-note">$1</div>');
    
    return html;
  }
  
  function filterReports() {
    const category = categoryFilter.value;
    const status = statusFilter.value;
    
    let filtered = [...allReports];
    
    if (status !== 'all') {
      filtered = filtered.filter(r => r.status === status);
    }
    
    renderReports(filtered);
  }
  
  // Articles Functions
  async function loadArticles() {
    try {
      const params = new URLSearchParams();
      const type = articleTypeFilter.value;
      const status = articleStatusFilter.value;
      const category = articleCategoryFilter.value;
      const date = reportDateFilter.value;
      
      if (type !== 'all') params.set('article_type', type);
      if (status !== 'all') params.set('status', status);
      if (category !== 'all') params.set('category', category);
      if (date) params.set('report_date', date);
      
      const response = await fetch(`/api/articles?${params.toString()}`);
      let articles = await response.json();
      
      const query = articleSearch.value.trim().toLowerCase();
      if (query) {
        articles = articles.filter(a =>
          (a.title && a.title.toLowerCase().includes(query)) ||
          (a.subtitle && a.subtitle.toLowerCase().includes(query)) ||
          (a.body && a.body.toLowerCase().includes(query)) ||
          (a.article_id && a.article_id.toLowerCase().includes(query))
        );
      }
      
      allArticles = articles;
      renderArticles(allArticles);
    } catch (error) {
      console.error('Error loading articles:', error);
      articlesList.innerHTML = '<p>Error loading articles. Please try again.</p>';
    }
  }
  
  function renderArticles(articles) {
    if (articles.length === 0) {
      articlesList.innerHTML = '<p>No articles found.</p>';
      return;
    }
    
    articlesList.innerHTML = articles.map(article => `
      <div class="article-card ${article.status}" data-article-id="${article.article_id}">
        <div class="article-card-header">
          <h3>${article.title}</h3>
          <span class="status-badge ${article.status}">${formatStatus(article.status)}</span>
        </div>
        <p class="article-subtitle">${article.subtitle || ''}</p>
        <div class="article-meta">
          <span class="article-type-badge">${article.article_type}</span>
          <span>📅 ${article.report_date || 'Unknown date'}</span>
          <span>📁 ${article.category || 'Uncategorized'}</span>
        </div>
        ${article.fact_source_review_passed !== null ? `
          <div class="review-indicator ${article.fact_source_review_passed ? 'passed' : 'failed'}">
            ${article.fact_source_review_passed ? '✓ Fact/Source Review Passed' : '✗ Fact/Source Review Failed'}
          </div>
        ` : ''}
      </div>
    `).join('');
    
    document.querySelectorAll('.article-card').forEach(card => {
      card.addEventListener('click', () => {
        const articleId = card.dataset.articleId;
        loadArticleDetail(articleId);
      });
    });
  }
  
  async function loadArticleDetail(articleId) {
    try {
      const response = await fetch(`/api/articles/${articleId}`);
      const article = await response.json();
      
      const historyResponse = await fetch(`/api/articles/${articleId}/reviews`);
      const reviewHistory = await historyResponse.json();
      
      const allowedActions = getAllowedActions(article.status);
      
      articleDetail.innerHTML = `
        <div class="article-detail-header">
          <h2>${article.title}</h2>
          <span class="status-badge large ${article.status}">${formatStatus(article.status)}</span>
        </div>
        ${article.subtitle ? `<p class="article-detail-subtitle">${article.subtitle}</p>` : ''}
        
        <div class="article-detail-meta">
          <div class="meta-item">
            <strong>Type:</strong> <span class="article-type-badge">${article.article_type}</span>
          </div>
          <div class="meta-item">
            <strong>Report Date:</strong> ${article.report_date || 'Unknown'}
          </div>
          <div class="meta-item">
            <strong>Category:</strong> ${article.category || 'Uncategorized'}
          </div>
          ${article.report_filename ? `
            <div class="meta-item">
              <strong>Source Report:</strong> <a href="#" class="link-to-report" data-filename="${article.report_filename}">${article.report_filename}</a>
            </div>
          ` : ''}
        </div>
        
        <div class="article-body">
          <h3>Article Content</h3>
          <div class="article-body-content">${article.body || 'No content available.'}</div>
        </div>
        
        ${article.sources ? `
          <div class="article-section sources-section">
            <h3>Sources</h3>
            <div class="article-sources">${formatSources(article.sources)}</div>
          </div>
        ` : ''}
        
        ${article.editorial_notes ? `
          <div class="article-section editorial-section">
            <h3>Editorial Notes</h3>
            <div class="editorial-note">${article.editorial_notes}</div>
          </div>
        ` : ''}
        
        ${article.uncertainty_notes ? `
          <div class="article-section uncertainty-section">
            <h3>Uncertainty Notes</h3>
            <div class="uncertainty-note">${article.uncertainty_notes}</div>
          </div>
        ` : ''}
        
        <div class="article-review-section">
          <h3>Review Status</h3>
          <div class="review-indicator large ${article.fact_source_review_passed ? 'passed' : 'failed'}">
            ${article.fact_source_review_passed !== null ? 
              (article.fact_source_review_passed ? '✓ Fact/Source Review Passed' : '✗ Fact/Source Review Failed') : 
              '— Not Yet Reviewed'}
          </div>
          
          ${article.reviewer_notes ? `
            <div class="reviewer-notes">
              <h4>Reviewer Notes</h4>
              <p>${article.reviewer_notes}</p>
            </div>
          ` : ''}
          
          ${article.risks_warnings ? `
            <div class="risks-warnings">
              <h4>Risks & Warnings</h4>
              <p class="risk-warning-text">${article.risks_warnings}</p>
            </div>
          ` : ''}
        </div>
        
        <div class="review-workflow-section">
          <h3>Review Actions</h3>
          <div class="review-actions" data-article-id="${article.article_id}">
            ${allowedActions.map(action => `
              <button class="review-action-btn ${action.class}" data-action="${action.action}" data-article-id="${article.article_id}">
                ${action.label}
              </button>
            `).join('')}
          </div>
          
          <div class="review-form hidden" id="review-form-${article.article_id}">
            <div class="review-form-header">
              <h4 id="review-form-title-${article.article_id}">Review Notes</h4>
            </div>
            <textarea id="review-notes-${article.article_id}" class="review-notes-input" placeholder="Add review notes..." rows="3"></textarea>
            <div class="review-form-actions">
              <button class="review-submit-btn" data-article-id="${article.article_id}">Submit</button>
              <button class="review-cancel-btn" data-article-id="${article.article_id}">Cancel</button>
            </div>
          </div>
        </div>
        
        <div class="review-history-section">
          <h3>Review History</h3>
          ${reviewHistory.length > 0 ? `
            <div class="review-history-list">
              ${reviewHistory.map(entry => `
                <div class="review-history-entry">
                  <div class="review-history-header">
                    <span class="review-action-badge ${entry.action}">${formatReviewAction(entry.action)}</span>
                    <span class="review-history-reviewer">${entry.reviewer}</span>
                    <span class="review-history-timestamp">${new Date(entry.timestamp).toLocaleString()}</span>
                  </div>
                  <div class="review-history-statuses">
                    ${entry.from_status !== entry.to_status ? 
                      `<span class="status-badge small ${entry.from_status}">${formatStatus(entry.from_status)}</span> → <span class="status-badge small ${entry.to_status}">${formatStatus(entry.to_status)}</span>` :
                      `<span class="status-badge small ${entry.to_status}">${formatStatus(entry.to_status)}</span>`
                    }
                  </div>
                  ${entry.notes ? `<div class="review-history-notes">${entry.notes}</div>` : ''}
                  ${entry.section ? `<div class="review-history-section">Section: ${entry.section}</div>` : ''}
                </div>
              `).join('')}
            </div>
          ` : '<p class="no-history">No review history yet.</p>'}
        </div>
        
        <div class="comments-section">
          <h3>Comments</h3>
          <div class="comments-form">
            <div class="comments-form-row">
              <input type="text" id="comment-author-${article.article_id}" class="comment-author-input" placeholder="Your name (optional)" value="local-reviewer">
            </div>
            <div class="comments-form-row">
              <textarea id="comment-content-${article.article_id}" class="comment-content-input" placeholder="Add a comment..." rows="3"></textarea>
            </div>
            <div class="comments-form-row">
              <select id="comment-section-${article.article_id}" class="comment-section-select">
                <option value="">General comment</option>
                <option value="body">Article Body</option>
                <option value="sources">Sources</option>
                <option value="editorial">Editorial Notes</option>
                <option value="uncertainty">Uncertainty Notes</option>
              </select>
              <input type="text" id="comment-source-ref-${article.article_id}" class="comment-source-ref-input" placeholder="Source reference (optional)">
            </div>
            <div class="comments-form-actions">
              <button class="comment-submit-btn" data-article-id="${article.article_id}">Add Comment</button>
            </div>
          </div>
          <div id="comments-list-${article.article_id}" class="comments-list">
            <!-- Comments will be loaded here -->
          </div>
        </div>
      `;
      
      const reportLink = articleDetail.querySelector('.link-to-report');
      if (reportLink) {
        reportLink.addEventListener('click', (e) => {
          e.preventDefault();
          const filename = e.target.dataset.filename;
          switchView('reports');
          loadReportDetail(filename);
        });
      }
      
      articleDetail.querySelectorAll('.review-action-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const action = e.target.dataset.action;
          const articleId = e.target.dataset.articleId;
          handleReviewAction(action, articleId);
        });
      });
      
      articleDetail.querySelectorAll('.review-submit-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const articleId = e.target.dataset.articleId;
          submitReview(articleId);
        });
      });
      
      articleDetail.querySelectorAll('.review-cancel-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const articleId = e.target.dataset.articleId;
          cancelReview(articleId);
        });
      });
      
      articleDetail.querySelectorAll('.comment-submit-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const articleId = e.target.dataset.articleId;
          addComment(articleId);
        });
      });
      
      loadComments(article.id);
      
      articlesListView.classList.add('hidden');
      articlesDetailView.classList.remove('hidden');
    } catch (error) {
      console.error('Error loading article:', error);
      articleDetail.innerHTML = '<p>Error loading article.</p>';
    }
  }
  
  function getAllowedActions(currentStatus) {
    const actions = {
      draft: [
        { action: 'submit_for_review', label: 'Submit for Review', class: 'btn-primary' }
      ],
      in_review: [
        { action: 'approve', label: 'Approve', class: 'btn-success' },
        { action: 'reject', label: 'Reject', class: 'btn-danger' },
        { action: 'request_changes', label: 'Request Changes', class: 'btn-warning' }
      ],
      needs_corrections: [
        { action: 'submit_for_review', label: 'Resubmit for Review', class: 'btn-primary' }
      ],
      approved: [
        { action: 'archive', label: 'Archive', class: 'btn-secondary', disabled: true }
      ],
      rejected: [
        { action: 'submit_for_review', label: 'Resubmit', class: 'btn-primary' }
      ],
      archived: []
    };
    return actions[currentStatus] || [];
  }
  
  function formatReviewAction(action) {
    const labels = {
      submit_for_review: 'Submitted for Review',
      approve: 'Approved',
      reject: 'Rejected',
      request_changes: 'Changes Requested',
      section_approve: 'Section Approved'
    };
    return labels[action] || action;
  }
  
  function handleReviewAction(action, articleId) {
    const form = document.getElementById(`review-form-${articleId}`);
    const title = document.getElementById(`review-form-title-${articleId}`);
    
    form.classList.remove('hidden');
    title.textContent = `Review Notes — ${formatReviewAction(action)}`;
    
    form.dataset.pendingAction = action;
  }
  
  async function submitReview(articleId) {
    const form = document.getElementById(`review-form-${articleId}`);
    const notes = document.getElementById(`review-notes-${articleId}`).value;
    const action = form.dataset.pendingAction;
    
    try {
      const response = await fetch(`/api/articles/${articleId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          notes,
          reviewer: 'local-reviewer'
        })
      });
      
      if (!response.ok) {
        const error = await response.json();
        alert(error.error || 'Failed to submit review');
        return;
      }
      
      loadArticleDetail(articleId);
    } catch (error) {
      console.error('Error submitting review:', error);
      alert('Failed to submit review');
    }
  }
  
  function cancelReview(articleId) {
    const form = document.getElementById(`review-form-${articleId}`);
    form.classList.add('hidden');
    document.getElementById(`review-notes-${articleId}`).value = '';
  }
  
  async function addComment(articleId) {
    const content = document.getElementById(`comment-content-${articleId}`).value;
    const author = document.getElementById(`comment-author-${articleId}`).value || 'local-reviewer';
    const section = document.getElementById(`comment-section-${articleId}`).value || null;
    const sourceRef = document.getElementById(`comment-source-ref-${articleId}`).value || null;
    
    if (!content.trim()) {
      alert('Comment content is required');
      return;
    }
    
    try {
      const response = await fetch(`/api/articles/${articleId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content,
          author,
          section,
          source_ref: sourceRef
        })
      });
      
      if (!response.ok) {
        const error = await response.json();
        alert(error.error || 'Failed to add comment');
        return;
      }
      
      document.getElementById(`comment-content-${articleId}`).value = '';
      document.getElementById(`comment-source-ref-${articleId}`).value = '';
      
      loadComments(articleId);
    } catch (error) {
      console.error('Error adding comment:', error);
      alert('Failed to add comment');
    }
  }
  
  // Comments Functions
  async function loadComments(articleId) {
    try {
      const response = await fetch(`/api/articles/${articleId}/comments/tree`);
      const commentsTree = await response.json();
      
      const commentsList = document.getElementById(`comments-list-${articleId}`);
      if (!commentsList) return;
      
      if (commentsTree.length === 0) {
        commentsList.innerHTML = '<p class="no-comments">No comments yet. Be the first to comment.</p>';
        return;
      }
      
      commentsList.innerHTML = renderCommentsTree(commentsTree, articleId);
      
      commentsList.querySelectorAll('.comment-reply-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const commentId = e.target.dataset.commentId;
          toggleReplyForm(articleId, commentId);
        });
      });
      
      commentsList.querySelectorAll('.comment-delete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const commentId = e.target.dataset.commentId;
          if (confirm('Are you sure you want to delete this comment?')) {
            deleteComment(articleId, commentId);
          }
        });
      });
      
      commentsList.querySelectorAll('.reply-submit-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const commentId = e.target.dataset.commentId;
          submitReply(articleId, commentId);
        });
      });
      
      commentsList.querySelectorAll('.reply-cancel-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const commentId = e.target.dataset.commentId;
          toggleReplyForm(articleId, commentId);
        });
      });
    } catch (error) {
      console.error('Error loading comments:', error);
    }
  }
  
  function renderCommentsTree(comments, articleId, depth = 0) {
    return comments.map(comment => `
      <div class="comment-item ${depth > 0 ? 'comment-reply' : ''}" data-comment-id="${comment.id}">
        <div class="comment-header">
          <span class="comment-author">${comment.author}</span>
          <span class="comment-timestamp">${new Date(comment.created_at).toLocaleString()}</span>
          ${comment.section ? `<span class="comment-section-badge">${comment.section}</span>` : ''}
          ${comment.source_ref ? `<span class="comment-source-ref">Ref: ${comment.source_ref}</span>` : ''}
        </div>
        <div class="comment-content">${comment.content}</div>
        <div class="comment-actions">
          <button class="comment-reply-btn" data-comment-id="${comment.id}">Reply</button>
          <button class="comment-delete-btn" data-comment-id="${comment.id}">Delete</button>
        </div>
        <div class="reply-form hidden" id="reply-form-${comment.id}">
          <textarea class="reply-content-input" placeholder="Write a reply..." rows="2"></textarea>
          <div class="reply-form-actions">
            <button class="reply-submit-btn" data-comment-id="${comment.id}">Submit Reply</button>
            <button class="reply-cancel-btn" data-comment-id="${comment.id}">Cancel</button>
          </div>
        </div>
        ${comment.replies && comment.replies.length > 0 ? `
          <div class="comment-replies">
            ${renderCommentsTree(comment.replies, articleId, depth + 1)}
          </div>
        ` : ''}
      </div>
    `).join('');
  }
  
  function toggleReplyForm(articleId, commentId) {
    const form = document.getElementById(`reply-form-${commentId}`);
    if (form) {
      form.classList.toggle('hidden');
    }
  }
  
  async function submitReply(articleId, parentId) {
    const form = document.getElementById(`reply-form-${parentId}`);
    const content = form.querySelector('.reply-content-input').value;
    const author = document.getElementById(`comment-author-${articleId}`)?.value || 'local-reviewer';
    
    if (!content.trim()) {
      alert('Reply content is required');
      return;
    }
    
    try {
      const response = await fetch(`/api/articles/${articleId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content,
          author,
          parent_id: parentId
        })
      });
      
      if (!response.ok) {
        const error = await response.json();
        alert(error.error || 'Failed to add reply');
        return;
      }
      
      loadComments(articleId);
    } catch (error) {
      console.error('Error adding reply:', error);
      alert('Failed to add reply');
    }
  }
  
  async function deleteComment(articleId, commentId) {
    try {
      const response = await fetch(`/api/articles/${articleId}/comments/${commentId}`, {
        method: 'DELETE'
      });
      
      if (!response.ok) {
        const error = await response.json();
        alert(error.error || 'Failed to delete comment');
        return;
      }
      
      loadComments(articleId);
    } catch (error) {
      console.error('Error deleting comment:', error);
      alert('Failed to delete comment');
    }
  }
  
  function formatStatus(status) {
    return status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }
  
  function formatSources(sources) {
    if (typeof sources === 'string') {
      return sources.split('\n').map(s => `<div class="source-item">${s}</div>`).join('');
    }
    if (Array.isArray(sources)) {
      return sources.map(s => `<div class="source-item">${s}</div>`).join('');
    }
    return '<div class="source-item">No sources available</div>';
  }
  
  function filterArticles() {
    loadArticles();
  }
  
  // Event listeners
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      switchView(btn.dataset.view);
    });
  });
  
  reportsBackBtn.addEventListener('click', () => {
    reportsListView.classList.remove('hidden');
    reportsDetailView.classList.add('hidden');
  });
  
  articlesBackBtn.addEventListener('click', () => {
    articlesListView.classList.remove('hidden');
    articlesDetailView.classList.add('hidden');
  });
  
  categoryFilter.addEventListener('change', filterReports);
  statusFilter.addEventListener('change', filterReports);
  articleTypeFilter.addEventListener('change', filterArticles);
  articleStatusFilter.addEventListener('change', filterArticles);
  articleCategoryFilter.addEventListener('change', filterArticles);
  articleSearch.addEventListener('input', filterArticles);
  reportDateFilter.addEventListener('change', filterArticles);
  
  loadReports();
});