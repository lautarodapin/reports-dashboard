import { useState, useEffect } from 'react';
import { useParams, Link } from '@tanstack/react-router';
import { getArticle, getReviewHistory, submitReview, getComments, addComment, deleteComment } from '../utils/api';
import type { Article, ReviewHistoryEntry, Comment as CommentType } from '../types';
import { formatStatus, formatReviewAction, getAllowedActions, formatSources } from '../utils/format';

export function ArticleDetail() {
  const { articleId } = useParams({ from: '/articles/$articleId' });
  const [article, setArticle] = useState<Article | null>(null);
  const [reviewHistory, setReviewHistory] = useState<ReviewHistoryEntry[]>([]);
  const [comments, setComments] = useState<CommentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewForm, setReviewForm] = useState<{ visible: boolean; action: string; notes: string }>({
    visible: false,
    action: '',
    notes: '',
  });
  const [commentForm, setCommentForm] = useState({
    content: '',
    author: 'local-reviewer',
    section: '',
    sourceRef: '',
  });
  const [replyForms, setReplyForms] = useState<Record<string, { visible: boolean; content: string }>>({});

  useEffect(() => {
    loadArticle();
  }, [articleId]);

  async function loadArticle() {
    try {
      setLoading(true);
      const [articleData, historyData, commentsData] = await Promise.all([
        getArticle(articleId),
        getReviewHistory(articleId),
        getComments(articleId),
      ]);
      setArticle(articleData);
      setReviewHistory(historyData);
      setComments(commentsData);
    } catch (err) {
      setError('Error loading article.');
      console.error('Error loading article:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmitReview() {
    if (!article) return;
    try {
      await submitReview(article.article_id, reviewForm.action, reviewForm.notes, 'local-reviewer');
      setReviewForm({ visible: false, action: '', notes: '' });
      loadArticle();
    } catch (err) {
      alert('Failed to submit review');
      console.error('Error submitting review:', err);
    }
  }

  async function handleAddComment() {
    if (!article || !commentForm.content.trim()) return;
    try {
      await addComment(article.article_id, {
        content: commentForm.content,
        author: commentForm.author || 'local-reviewer',
        section: commentForm.section || undefined,
        source_ref: commentForm.sourceRef || undefined,
      });
      setCommentForm({ content: '', author: 'local-reviewer', section: '', sourceRef: '' });
      const commentsData = await getComments(article.article_id);
      setComments(commentsData);
    } catch (err) {
      alert('Failed to add comment');
      console.error('Error adding comment:', err);
    }
  }

  async function handleDeleteComment(commentId: string) {
    if (!article || !confirm('Are you sure you want to delete this comment?')) return;
    try {
      await deleteComment(article.article_id, commentId);
      const commentsData = await getComments(article.article_id);
      setComments(commentsData);
    } catch (err) {
      alert('Failed to delete comment');
      console.error('Error deleting comment:', err);
    }
  }

  async function handleSubmitReply(parentId: string) {
    if (!article) return;
    const replyForm = replyForms[parentId];
    if (!replyForm || !replyForm.content.trim()) return;
    
    try {
      await addComment(article.article_id, {
        content: replyForm.content,
        author: commentForm.author || 'local-reviewer',
        parent_id: parentId,
      });
      setReplyForms({ ...replyForms, [parentId]: { visible: false, content: '' } });
      const commentsData = await getComments(article.article_id);
      setComments(commentsData);
    } catch (err) {
      alert('Failed to add reply');
      console.error('Error adding reply:', err);
    }
  }

  function toggleReplyForm(commentId: string) {
    setReplyForms({
      ...replyForms,
      [commentId]: {
        visible: !replyForms[commentId]?.visible,
        content: replyForms[commentId]?.content || '',
      },
    });
  }

  function renderComments(comments: CommentType[], depth: number = 0): React.ReactNode {
    return comments.map(comment => (
      <div key={comment.id} className={`comment-item ${depth > 0 ? 'comment-reply' : ''}`}>
        <div className="comment-header">
          <span className="comment-author">{comment.author}</span>
          <span className="comment-timestamp">{new Date(comment.created_at).toLocaleString()}</span>
          {comment.section && <span className="comment-section-badge">{comment.section}</span>}
          {comment.source_ref && <span className="comment-source-ref">Ref: {comment.source_ref}</span>}
        </div>
        <div className="comment-content">{comment.content}</div>
        <div className="comment-actions">
          <button className="comment-reply-btn" onClick={() => toggleReplyForm(comment.id)}>
            Reply
          </button>
          <button className="comment-delete-btn" onClick={() => handleDeleteComment(comment.id)}>
            Delete
          </button>
        </div>
        {replyForms[comment.id]?.visible && (
          <div className="reply-form">
            <textarea
              className="reply-content-input"
              placeholder="Write a reply..."
              rows={2}
              value={replyForms[comment.id]?.content || ''}
              onChange={(e) => setReplyForms({
                ...replyForms,
                [comment.id]: { ...replyForms[comment.id], content: e.target.value },
              })}
            />
            <div className="reply-form-actions">
              <button className="reply-submit-btn" onClick={() => handleSubmitReply(comment.id)}>
                Submit Reply
              </button>
              <button className="reply-cancel-btn" onClick={() => toggleReplyForm(comment.id)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {comment.replies && comment.replies.length > 0 && (
          <div className="comment-replies">
            {renderComments(comment.replies, depth + 1)}
          </div>
        )}
      </div>
    ));
  }

  if (loading) return <div className="loading">Loading article...</div>;
  if (error) return <div className="error">{error}</div>;
  if (!article) return <div className="error">Article not found.</div>;

  const allowedActions = getAllowedActions(article.status);

  return (
    <div className="article-detail-view">
      <Link to="/articles" className="back-button">← Back to Articles</Link>
      
      <div className="article-detail">
        <div className="article-detail-header">
          <h2>{article.title}</h2>
          <span className={`status-badge large ${article.status}`}>
            {formatStatus(article.status)}
          </span>
        </div>
        
        {article.subtitle && (
          <p className="article-detail-subtitle">{article.subtitle}</p>
        )}
        
        <div className="article-detail-meta">
          <div className="meta-item">
            <strong>Type:</strong> <span className="article-type-badge">{article.article_type}</span>
          </div>
          <div className="meta-item">
            <strong>Report Date:</strong> {article.report_date || 'Unknown'}
          </div>
          <div className="meta-item">
            <strong>Category:</strong> {article.category || 'Uncategorized'}
          </div>
          {article.report_filename && (
            <div className="meta-item">
              <strong>Source Report:</strong>{' '}
              <Link to="/reports/$filename" params={{ filename: article.report_filename }}>
                {article.report_filename}
              </Link>
            </div>
          )}
        </div>

        <div className="article-body">
          <h3>Article Content</h3>
          <div className="article-body-content">
            {article.body || 'No content available.'}
          </div>
        </div>

        {article.sources && (
          <div className="article-section sources-section">
            <h3>Sources</h3>
            <div
              className="article-sources"
              dangerouslySetInnerHTML={{ __html: formatSources(article.sources) }}
            />
          </div>
        )}

        {article.editorial_notes && (
          <div className="article-section editorial-section">
            <h3>Editorial Notes</h3>
            <div className="editorial-note">{article.editorial_notes}</div>
          </div>
        )}

        {article.uncertainty_notes && (
          <div className="article-section uncertainty-section">
            <h3>Uncertainty Notes</h3>
            <div className="uncertainty-note">{article.uncertainty_notes}</div>
          </div>
        )}

        <div className="article-review-section">
          <h3>Review Status</h3>
          <div className={`review-indicator large ${article.fact_source_review_passed ? 'passed' : 'failed'}`}>
            {article.fact_source_review_passed !== null
              ? (article.fact_source_review_passed ? '✓ Fact/Source Review Passed' : '✗ Fact/Source Review Failed')
              : '— Not Yet Reviewed'}
          </div>

          {article.reviewer_notes && (
            <div className="reviewer-notes">
              <h4>Reviewer Notes</h4>
              <p>{article.reviewer_notes}</p>
            </div>
          )}

          {article.risks_warnings && (
            <div className="risks-warnings">
              <h4>Risks & Warnings</h4>
              <p className="risk-warning-text">{article.risks_warnings}</p>
            </div>
          )}
        </div>

        <div className="review-workflow-section">
          <h3>Review Actions</h3>
          <div className="review-actions">
            {allowedActions.map((action) => (
              <button
                key={action.action}
                className={`review-action-btn ${action.class}`}
                onClick={() => setReviewForm({ visible: true, action: action.action, notes: '' })}
              >
                {action.label}
              </button>
            ))}
          </div>

          {reviewForm.visible && (
            <div className="review-form">
              <div className="review-form-header">
                <h4>Review Notes — {formatReviewAction(reviewForm.action)}</h4>
              </div>
              <textarea
                className="review-notes-input"
                placeholder="Add review notes..."
                rows={3}
                value={reviewForm.notes}
                onChange={(e) => setReviewForm({ ...reviewForm, notes: e.target.value })}
              />
              <div className="review-form-actions">
                <button className="review-submit-btn" onClick={handleSubmitReview}>
                  Submit
                </button>
                <button
                  className="review-cancel-btn"
                  onClick={() => setReviewForm({ visible: false, action: '', notes: '' })}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="review-history-section">
          <h3>Review History</h3>
          {reviewHistory.length > 0 ? (
            <div className="review-history-list">
              {reviewHistory.map((entry, index) => (
                <div key={index} className="review-history-entry">
                  <div className="review-history-header">
                    <span className={`review-action-badge ${entry.action}`}>
                      {formatReviewAction(entry.action)}
                    </span>
                    <span className="review-history-reviewer">{entry.reviewer}</span>
                    <span className="review-history-timestamp">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="review-history-statuses">
                    {entry.from_status !== entry.to_status ? (
                      <>
                        <span className={`status-badge small ${entry.from_status}`}>
                          {formatStatus(entry.from_status)}
                        </span>
                        {' → '}
                        <span className={`status-badge small ${entry.to_status}`}>
                          {formatStatus(entry.to_status)}
                        </span>
                      </>
                    ) : (
                      <span className={`status-badge small ${entry.to_status}`}>
                        {formatStatus(entry.to_status)}
                      </span>
                    )}
                  </div>
                  {entry.notes && <div className="review-history-notes">{entry.notes}</div>}
                  {entry.section && <div className="review-history-section">Section: {entry.section}</div>}
                </div>
              ))}
            </div>
          ) : (
            <p className="no-history">No review history yet.</p>
          )}
        </div>

        <div className="comments-section">
          <h3>Comments</h3>
          <div className="comments-form">
            <div className="comments-form-row">
              <input
                type="text"
                className="comment-author-input"
                placeholder="Your name (optional)"
                value={commentForm.author}
                onChange={(e) => setCommentForm({ ...commentForm, author: e.target.value })}
              />
            </div>
            <div className="comments-form-row">
              <textarea
                className="comment-content-input"
                placeholder="Add a comment..."
                rows={3}
                value={commentForm.content}
                onChange={(e) => setCommentForm({ ...commentForm, content: e.target.value })}
              />
            </div>
            <div className="comments-form-row">
              <select
                className="comment-section-select"
                value={commentForm.section}
                onChange={(e) => setCommentForm({ ...commentForm, section: e.target.value })}
              >
                <option value="">General comment</option>
                <option value="body">Article Body</option>
                <option value="sources">Sources</option>
                <option value="editorial">Editorial Notes</option>
                <option value="uncertainty">Uncertainty Notes</option>
              </select>
              <input
                type="text"
                className="comment-source-ref-input"
                placeholder="Source reference (optional)"
                value={commentForm.sourceRef}
                onChange={(e) => setCommentForm({ ...commentForm, sourceRef: e.target.value })}
              />
            </div>
            <div className="comments-form-actions">
              <button className="comment-submit-btn" onClick={handleAddComment}>
                Add Comment
              </button>
            </div>
          </div>
          <div className="comments-list">
            {comments.length === 0 ? (
              <p className="no-comments">No comments yet. Be the first to comment.</p>
            ) : (
              renderComments(comments)
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
