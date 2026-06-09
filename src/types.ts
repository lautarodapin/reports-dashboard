export interface Report {
  filename: string;
  date: string | null;
  title: string;
  totalItems: number;
  status: string;
  sections: string[];
  categories: string[];
  preview: string;
}

export interface Article {
  article_id: string;
  title: string;
  subtitle?: string;
  body?: string;
  article_type: string;
  status: string;
  report_date?: string;
  category?: string;
  sources?: string | string[];
  editorial_notes?: string;
  uncertainty_notes?: string;
  reviewer_notes?: string;
  risks_warnings?: string;
  fact_source_review_passed?: boolean | null;
  report_filename?: string;
  updated_at?: string;
  review_history?: ReviewHistoryEntry[];
}

export interface Sidecar {
  reviewer_notes?: string;
  risks_warnings?: string;
  fact_source_review_passed?: boolean;
  comments?: Comment[];
  review_history?: ReviewHistoryEntry[];
  updated_at?: string;
}

export interface Comment {
  id: string;
  article_id: string;
  author: string;
  content: string;
  section?: string | null;
  source_ref?: string | null;
  parent_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CommentWithReplies extends Comment {
  replies: CommentWithReplies[];
}

export interface ReviewHistoryEntry {
  action: string;
  from_status: string;
  to_status: string;
  reviewer: string;
  notes: string;
  section?: string | null;
  timestamp?: string;
}

export interface ReviewAction {
  action: string;
  notes?: string;
  reviewer?: string;
  section?: string;
}

export interface ArticleUpdate {
  status?: string;
  reviewer_notes?: string;
  risks_warnings?: string;
  fact_source_review_passed?: boolean;
}