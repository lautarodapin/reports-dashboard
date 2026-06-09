import { useState, useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { getReports } from '../utils/api';
import type { Report, ReportFilters } from '../types';
import { formatStatus } from '../utils/format';

export function ReportsList() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<ReportFilters>({ status: 'all' });

  useEffect(() => {
    loadReports();
  }, []);

  async function loadReports() {
    try {
      setLoading(true);
      const data = await getReports();
      setReports(data);
    } catch (err) {
      setError('Error loading reports. Please try again.');
      console.error('Error loading reports:', err);
    } finally {
      setLoading(false);
    }
  }

  const filteredReports = reports.filter(report => {
    if (filters.status && filters.status !== 'all' && report.status !== filters.status) {
      return false;
    }
    return true;
  });

  if (loading) return <div className="loading">Loading reports...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="reports-view">
      <div className="filters">
        <label htmlFor="status-filter">Filter by status:</label>
        <select
          id="status-filter"
          value={filters.status || 'all'}
          onChange={(e) => setFilters({ ...filters, status: e.target.value as ReportFilters['status'] })}
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="needs_review">Needs Review</option>
          <option value="approved">Approved</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      <div className="reports-grid">
        {filteredReports.length === 0 ? (
          <p>No reports found.</p>
        ) : (
          filteredReports.map((report) => (
            <Link
              key={report.filename}
              to="/reports/$filename"
              params={{ filename: report.filename }}
              className={`report-card ${report.status}`}
            >
              <h3>{report.title}</h3>
              <div className="report-meta">
                <span>📅 {report.date || 'Unknown date'}</span>
                <span>📰 {report.totalItems} items</span>
                <span className={`status-badge ${report.status}`}>
                  {formatStatus(report.status)}
                </span>
              </div>
              <p className="report-preview">{report.preview}</p>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
