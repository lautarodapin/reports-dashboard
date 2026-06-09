import { useState, useEffect } from 'react';
import { useParams, Link } from '@tanstack/react-router';
import { getReportContent } from '../utils/api';
import { parseMarkdown } from '../utils/format';

export function ReportDetail() {
  const { filename } = useParams({ from: '/reports/$filename' });
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadReport();
  }, [filename]);

  async function loadReport() {
    try {
      setLoading(true);
      const data = await getReportContent(filename);
      setContent(data.content);
    } catch (err) {
      setError('Error loading report.');
      console.error('Error loading report:', err);
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <div className="loading">Loading report...</div>;
  if (error) return <div className="error">{error}</div>;
  if (!content) return <div className="error">Report not found.</div>;

  const title = filename.replace('daily-summary-', 'Daily Summary — ').replace('.md', '');
  const contentHtml = parseMarkdown(content);

  return (
    <div className="report-detail-view">
      <Link to="/" className="back-button">← Back to Reports</Link>
      <div className="report-detail">
        <h2>{title}</h2>
        <div dangerouslySetInnerHTML={{ __html: contentHtml }} />
      </div>
    </div>
  );
}
