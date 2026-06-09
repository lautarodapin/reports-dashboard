import type { Article, ArticleFilters, ReviewHistoryEntry, Comment } from '../types';

const API_BASE = '/api';

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }
  return response.json();
}

async function postJson<T>(url: string, data: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || `API error: ${response.status}`);
  }
  return response.json();
}

export async function getReports() {
  return fetchJson<unknown[]>(`${API_BASE}/reports`);
}

export async function getReportContent(filename: string) {
  return fetchJson<{ filename: string; content: string }>(`${API_BASE}/reports/${filename}`);
}

export async function getArticles(filters: ArticleFilters = {}) {
  const params = new URLSearchParams();
  if (filters.article_type && filters.article_type !== 'all') params.set('article_type', filters.article_type);
  if (filters.status && filters.status !== 'all') params.set('status', filters.status);
  if (filters.category) params.set('category', filters.category);
  if (filters.report_date) params.set('report_date', filters.report_date);
  
  const query = params.toString();
  return fetchJson<Article[]>(`${API_BASE}/articles${query ? `?${query}` : ''}`);
}

export async function getArticle(id: string) {
  return fetchJson<Article>(`${API_BASE}/articles/${id}`);
}

export async function getReviewHistory(articleId: string): Promise<ReviewHistoryEntry[]> {
  return fetchJson<ReviewHistoryEntry[]>(`${API_BASE}/articles/${articleId}/reviews`);
}

export async function submitReview(articleId: string, action: string, notes: string, reviewer: string): Promise<void> {
  await postJson(`${API_BASE}/articles/${articleId}/review`, { action, notes, reviewer });
}

export async function getComments(articleId: string): Promise<Comment[]> {
  return fetchJson<Comment[]>(`${API_BASE}/articles/${articleId}/comments/tree`);
}

export async function addComment(articleId: string, data: { content: string; author: string; section?: string; source_ref?: string; parent_id?: string }): Promise<Comment> {
  return postJson<Comment>(`${API_BASE}/articles/${articleId}/comments`, data);
}

export async function deleteComment(articleId: string, commentId: string): Promise<void> {
  const response = await fetch(`${API_BASE}/articles/${articleId}/comments/${commentId}`, { method: 'DELETE' });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || `API error: ${response.status}`);
  }
}
