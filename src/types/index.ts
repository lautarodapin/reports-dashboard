export interface Report {
  filename: string;
  date: string | null;
  title: string;
  totalItems: number;
  status: ReportStatus;
  sections: string[];
  categories: string[];
  preview: string;
}

export type ReportStatus = 'draft' | 'needs_review' | 'approved' | 'archived';

export interface ReportDetail extends Report {
  content: string;
}

export interface Article {
  article_id: string;
  title: string;
  subtitle?: string;
  body?: string;
  article_type: ArticleType;
  status: ArticleStatus;
  category?: string;
  report_date?: string;
  report_filename?: string;
  sources?: string | string[];
  editorial_notes?: string;
  uncertainty_notes?: string;
  fact_source_review_passed: boolean | null;
  reviewer_notes?: string;
  risks_warnings?: string;
}

export type ArticleType =
  | 'scandal'
  | 'milei-positive'
  | 'kirchnerism-negative'
  | 'investigating'
  | 'weak'
  | 'decision'
  | 'next-action';

export type ArticleStatus =
  | 'draft'
  | 'needs_corrections'
  | 'needs_review'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'archived';

export interface ReviewHistoryEntry {
  action: string;
  reviewer: string;
  timestamp: string;
  from_status: ArticleStatus;
  to_status: ArticleStatus;
  notes?: string;
  section?: string;
}

export interface Comment {
  id: string;
  article_id: string;
  author: string;
  content: string;
  section?: string;
  source_ref?: string;
  parent_id?: string;
  created_at: string;
  updated_at: string;
  replies?: Comment[];
}

export interface ReviewAction {
  action: string;
  label: string;
  class: string;
  disabled?: boolean;
}

export interface ArticleFilters {
  article_type?: ArticleType | 'all';
  status?: ArticleStatus | 'all';
  category?: string;
  report_date?: string;
  search?: string;
}

export interface ReportFilters {
  status?: ReportStatus | 'all';
  category?: string;
}
