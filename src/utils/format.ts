import type { ArticleStatus, ReviewAction } from '../types';

export function formatStatus(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

export function formatReviewAction(action: string): string {
  const labels: Record<string, string> = {
    submit_for_review: 'Submitted for Review',
    approve: 'Approved',
    reject: 'Rejected',
    request_changes: 'Changes Requested',
    section_approve: 'Section Approved',
  };
  return labels[action] || action;
}

export function getAllowedActions(currentStatus: ArticleStatus): ReviewAction[] {
  const actions: Record<ArticleStatus, ReviewAction[]> = {
    draft: [
      { action: 'submit_for_review', label: 'Submit for Review', class: 'btn-primary' },
    ],
    in_review: [
      { action: 'approve', label: 'Approve', class: 'btn-success' },
      { action: 'reject', label: 'Reject', class: 'btn-danger' },
      { action: 'request_changes', label: 'Request Changes', class: 'btn-warning' },
    ],
    needs_corrections: [
      { action: 'submit_for_review', label: 'Resubmit for Review', class: 'btn-primary' },
    ],
    approved: [
      { action: 'archive', label: 'Archive', class: 'btn-secondary', disabled: true },
    ],
    rejected: [
      { action: 'submit_for_review', label: 'Resubmit', class: 'btn-primary' },
    ],
    needs_review: [],
    archived: [],
  };
  return actions[currentStatus] || [];
}

export function parseMarkdown(md: string): string {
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

export function formatSources(sources: string | string[] | undefined): string {
  if (!sources) return '<div class="source-item">No sources available</div>';
  if (typeof sources === 'string') {
    return sources.split('\n').map(s => `<div class="source-item">${s}</div>`).join('');
  }
  if (Array.isArray(sources)) {
    return sources.map(s => `<div class="source-item">${s}</div>`).join('');
  }
  return '<div class="source-item">No sources available</div>';
}
