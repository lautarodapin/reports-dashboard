import { useState, useEffect, useCallback } from 'react';
import { Link } from '@tanstack/react-router';
import { getArticles } from '../utils/api';
import type { Article, ArticleFilters } from '../types';
import { formatStatus } from '../utils/format';

export function ArticlesList() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<ArticleFilters>({
    article_type: 'all',
    status: 'all',
    category: 'all',
    search: '',
  });

  const loadArticles = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getArticles(filters);
      
      if (filters.search) {
        const query = filters.search.toLowerCase();
        const filtered = data.filter(a =>
          (a.title && a.title.toLowerCase().includes(query)) ||
          (a.subtitle && a.subtitle.toLowerCase().includes(query)) ||
          (a.body && a.body.toLowerCase().includes(query)) ||
          (a.article_id && a.article_id.toLowerCase().includes(query))
        );
        setArticles(filtered);
      } else {
        setArticles(data);
      }
    } catch (err) {
      setError('Error loading articles. Please try again.');
      console.error('Error loading articles:', err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  if (loading) return <div className="loading">Loading articles...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="articles-view">
      <div className="filters">
        <input
          type="text"
          placeholder="Search articles..."
          className="search-input"
          value={filters.search || ''}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
        />

        <label htmlFor="article-type-filter">Type:</label>
        <select
          id="article-type-filter"
          value={filters.article_type || 'all'}
          onChange={(e) => setFilters({ ...filters, article_type: e.target.value as ArticleFilters['article_type'] })}
        >
          <option value="all">All Types</option>
          <option value="scandal">Scandal</option>
          <option value="milei-positive">Milei Positive</option>
          <option value="kirchnerism-negative">Kirchnerism Negative</option>
          <option value="investigating">Investigating</option>
          <option value="weak">Weak/Uncertain</option>
          <option value="decision">Decision Needed</option>
          <option value="next-action">Next Action</option>
        </select>

        <label htmlFor="article-status-filter">Status:</label>
        <select
          id="article-status-filter"
          value={filters.status || 'all'}
          onChange={(e) => setFilters({ ...filters, status: e.target.value as ArticleFilters['status'] })}
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="needs_corrections">Needs Corrections</option>
          <option value="needs_review">Needs Review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="archived">Archived</option>
        </select>

        <label htmlFor="article-category-filter">Category:</label>
        <select
          id="article-category-filter"
          value={filters.category || 'all'}
          onChange={(e) => setFilters({ ...filters, category: e.target.value === 'all' ? undefined : e.target.value })}
        >
          <option value="all">All Categories</option>
          <option value="scandals">Scandals</option>
          <option value="milei-positive">Milei Positive</option>
          <option value="kirchnerism-negative">Kirchnerism Negative</option>
          <option value="investigating">Investigating</option>
        </select>

        <label htmlFor="report-date-filter">Date:</label>
        <input
          type="date"
          id="report-date-filter"
          value={filters.report_date || ''}
          onChange={(e) => setFilters({ ...filters, report_date: e.target.value || undefined })}
        />
      </div>

      <div className="articles-grid">
        {articles.length === 0 ? (
          <p>No articles found.</p>
        ) : (
          articles.map((article) => (
            <Link
              key={article.article_id}
              to="/articles/$articleId"
              params={{ articleId: article.article_id }}
              className={`article-card ${article.status}`}
            >
              <div className="article-card-header">
                <h3>{article.title}</h3>
                <span className={`status-badge ${article.status}`}>
                  {formatStatus(article.status)}
                </span>
              </div>
              <p className="article-subtitle">{article.subtitle || ''}</p>
              <div className="article-meta">
                <span className="article-type-badge">{article.article_type}</span>
                <span>📅 {article.report_date || 'Unknown date'}</span>
                <span>📁 {article.category || 'Uncategorized'}</span>
              </div>
              {article.fact_source_review_passed !== null && (
                <div className={`review-indicator ${article.fact_source_review_passed ? 'passed' : 'failed'}`}>
                  {article.fact_source_review_passed ? '✓ Fact/Source Review Passed' : '✗ Fact/Source Review Failed'}
                </div>
              )}
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
