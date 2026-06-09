# Collector Foundry - Local Reports Dashboard v0

A local web dashboard for viewing daily reports produced by Collector Foundry and the Argentina News Monitoring workflow.

## Features

- **Report List**: View all daily reports sorted by date (latest first)
- **Report Detail**: Click any report to see full details with rendered markdown
- **Status Badges**: Visual indicators for report status (draft, needs_review, approved, archived)
- **Category Filtering**: Filter reports by category (v0 basic implementation)
- **Source Links**: All source links are preserved and clickable
- **Responsive Design**: Works on desktop and mobile devices
- **Local-Only Access**: No public publishing, no authentication required
- **Article Review**: Full article listing with type, status, category, and date filters
- **Search**: Client-side search across article titles, subtitles, and body text
- **Article Detail**: View article content with source links, editorial notes, and uncertainty notes
- **Review Metadata**: Fact/source review status, reviewer notes, and risk warnings

## Requirements Met

1. ✅ List all daily reports
2. ✅ Show the latest report first
3. ✅ Open a report detail page
4. ✅ Display all report sections
5. ✅ Show source links for each item
6. ✅ Show report status
7. ✅ Allow filtering by category
8. ✅ Do not publish anything publicly
9. ✅ Do not fetch private or paywalled content
10. ✅ Clearly separate factual summaries from editorial framing

## Quick Start

### Prerequisites

- Node.js (v18 or later, with `--watch` support)
- portless (for HTTPS access via `reports.localhost`)

### Running the Dashboard

1. **Start via portless (recommended):**

   ```bash
   cd reports-dashboard
   npm start
   ```

   This runs `portless reports node server.js`, which:
   - Starts the Node.js server on a configurable port (default: 3000)
   - Routes `https://reports.localhost` to the server via the portless proxy

2. **Start directly (no portless):**

   ```bash
   npm run start:direct
   ```

   The server will start on a random available port (default) or a port specified by the `PORT` environment variable or `--port` flag. The actual port is printed in the console output.

3. **Port configuration:**

   You can configure the server port via environment variable or CLI flag:

   ```bash
   PORT=4000 npm run start:direct   # environment variable
   node server.js --port 4000       # CLI flag
   ```

   The Vite dev server port defaults to 5173 and can be overridden with `VITE_PORT`:

   ```bash
   VITE_PORT=3000 npm run dev
   ```

4. **Development mode (auto-restart on changes):**

   ```bash
   npm run dev
   ```

   Uses `--watch` flag for auto-restart when files change.

5. **Access the dashboard:**

   - Via portless: `https://reports.localhost/`
   - Direct: `http://localhost:<port>` (the port is printed when the server starts)

## macOS Auto-Start with Automator

To make the dashboard start automatically when you log in:

### Option 1: Using Scripts (Recommended)

1. **Start the dashboard:**

   ```bash
   cd COLA
   ./scripts/start-dashboard.sh
   ```

   Default port: 4173 (avoids common dev ports). To use a different port:

   ```bash
   PORT=4200 ./scripts/start-dashboard.sh
   ```

2. **Stop the dashboard:**

   ```bash
   ./scripts/stop-dashboard.sh
   ```

3. **Create Automator app for auto-start:**

   - Open **Automator** (search in Spotlight)
   - Click **New Document** → **Application**
   - Search for "Run Shell Script" and drag it to the workflow
   - Paste this command:

     ```bash
     cd /Users/lauta/my-projects/paperclip-projects/COLA && ./scripts/start-dashboard.sh
     ```

   - Save as **"Start Local Reports Dashboard"** in `~/Applications/`
   - Open **System Settings** → **General** → **Login Items**
   - Click **+** and add **Start Local Reports Dashboard.app**

4. **Verify:**

   ```bash
   # Check if running
   cat .dashboard.pid
   curl http://localhost:4173

   # View logs
   tail -f logs/dashboard.log
   ```

### Option 2: Using LaunchAgent (Advanced)

Create `~/Library/LaunchAgents/com.collector-foundry.reports-dashboard.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.collector-foundry.reports-dashboard</string>
    <key>ProgramArguments</key>
    <array>
        <string>/bin/bash</string>
        <string>/Users/lauta/my-projects/paperclip-projects/COLA/scripts/start-dashboard.sh</string>
    </array>
    <key>WorkingDirectory</key>
    <string>/Users/lauta/my-projects/paperclip-projects/COLA</string>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <dict>
        <key>SuccessfulExit</key>
        <false/>
    </dict>
    <key>StandardOutPath</key>
    <string>/Users/lauta/my-projects/paperclip-projects/COLA/logs/dashboard.log</string>
    <key>StandardErrorPath</key>
    <string>/Users/lauta/my-projects/paperclip-projects/COLA/logs/dashboard-error.log</string>
</dict>
</plist>
```

Then load it:

```bash
launchctl load ~/Library/LaunchAgents/com.collector-foundry.reports-dashboard.plist
```

## File Structure

```
reports-dashboard/
├── server.js          # Node.js API server
├── index.html         # Frontend HTML
├── style.css          # Responsive CSS
├── app.js             # Frontend JavaScript
├── start.sh           # Startup script
└── README.md          # This file
```

## Data Source

Reports are read from the `../output/` directory. The dashboard looks for files matching the pattern `daily-summary-YYYY-MM-DD.md`.

## Development

### Adding New Reports

1. Create a markdown file in `../output/` with the naming pattern `daily-summary-YYYY-MM-DD.md`
2. The dashboard will automatically pick up new reports

### Customizing the Dashboard

- Edit `style.css` for visual changes
- Edit `app.js` for functionality changes
- Edit `server.js` for API changes

## Technical Details

- **Backend**: Node.js HTTP server
- **Frontend**: Vanilla HTML/CSS/JavaScript (no frameworks)
- **Data Format**: Markdown files parsed to JSON
- **Port**: 3000 (configurable via PORT env var)
- **Protocol**: HTTP locally, HTTPS via portless proxy

## Safety Features

- Read-only access to public information
- No private data exposure
- Local-only access (no external network)
- No authentication required for local MVP
- Clear separation of factual vs editorial content

## Article API (Phase 2)

The dashboard includes a backend API for managing article reviews with filtering and status updates. This implements the Article Review Dashboard - Phase 2: Backend API Extensions.

### Features

- **Article Listing**: Get all articles with optional filtering
- **Article Detail**: Get full article details with review metadata
- **Review Updates**: Update article review status and metadata
- **Sidecar Storage**: Review metadata stored separately in JSON files
- **Input Validation**: Prevents invalid status transitions and field types
- **Error Handling**: Proper HTTP status codes for all error cases

### Article Endpoints

#### List Articles
```bash
GET /api/articles
```

Returns all articles ordered by creation date (newest first). Supports filtering:

```bash
# Filter by article type
GET /api/articles?article_type=analysis

# Filter by status
GET /api/articles?status=approved

# Filter by report date
GET /api/articles?report_date=2026-06-08

# Filter by category
GET /api/articles?category=economy

# Combine filters
GET /api/articles?article_type=news&status=draft&report_date=2026-06-08&category=politics
```

**Filter Parameters:**
- `article_type`: news, analysis, opinion, report, summary
- `status`: draft, needs_corrections, needs_review, approved, rejected, archived
- `report_date`: YYYY-MM-DD format
- `category`: economy, politics, security, etc.

**Response:** Array of article objects with review metadata.

#### Get Article Detail
```bash
GET /api/articles/:id
```

Returns full article details including review metadata from sidecar files.

**Response:** Single article object with review metadata.

#### Update Article Review
```bash
PATCH /api/articles/:id
Content-Type: application/json

{
  "status": "approved",
  "reviewer_notes": "Approved after source verification",
  "risks_warnings": "Low risk",
  "fact_source_review_passed": true
}
```

**Update Fields:**
- `status`: New review status (draft, needs_corrections, needs_review, approved, rejected, archived)
- `reviewer_notes`: Notes from reviewer (string)
- `risks_warnings`: Risks or warnings (string)
- `fact_source_review_passed`: Boolean flag for fact/source review

**Validation:**
- Returns 400 for invalid status values
- Returns 400 for invalid field types
- Returns 404 for non-existent articles
- Returns 500 for server errors

### Sidecar Metadata

Review metadata is stored in separate JSON files in the `reviews/` directory:
- `reviews/{article_id}.json`
- Contains: reviewer_notes, risks_warnings, fact_source_review_passed, updated_at
- Created automatically on first update

### Data Storage

**Articles:** Stored in `../output/articles.jsonl` (JSONL format)
**Review Metadata:** Stored in `../reviews/{article_id}.json` (JSON format)

### Example Responses

**List Articles:**
```json
[
  {
    "schema_version": "article-review/v0",
    "article_id": "art-2026-06-08-001",
    "title": "Argentina Economic Outlook Q2 2026",
    "article_type": "analysis",
    "status": "approved",
    "review_metadata": {
      "reviewer_notes": "Approved after source verification",
      "risks_warnings": "Government source may be biased",
      "fact_source_review_passed": false,
      "updated_at": "2026-06-08T13:45:32.209Z"
    }
  }
]
```

**Get Article Detail:**
```json
{
  "schema_version": "article-review/v0",
  "article_id": "art-2026-06-08-001",
  "title": "Argentina Economic Outlook Q2 2026",
  "article_type": "analysis",
  "status": "approved",
  "body": "Full article text here...",
  "sources": ["https://reuters.com/article/123"],
  "review_metadata": {
    "reviewer_notes": "Approved after source verification",
    "risks_warnings": "Government source may be biased",
    "fact_source_review_passed": false,
    "updated_at": "2026-06-08T13:45:32.209Z"
  }
}
```

**Update Article Review:**
```json
{
  "schema_version": "article-review/v0",
  "article_id": "art-2026-06-08-002",
  "title": "Milei's Foreign Policy Shifts",
  "article_type": "news",
  "status": "approved",
  "review_metadata": {
    "reviewer_notes": "Test update",
    "updated_at": "2026-06-08T13:55:46.718Z"
  }
}
```

## Known Limitations

1. **No Authentication**: This is a local-only dashboard with no authentication. Do not expose to public networks.

2. **File-Based Storage**: Articles are stored in JSONL format which doesn't support concurrent writes. Only one update at a time is safe.

3. **No Transactional Updates**: PATCH requests update both the JSONL file and sidecar files separately. If one fails, the other may succeed, leading to inconsistency.

4. **Limited Filtering**: Filtering is exact-match only. No partial text search or date range queries.

5. **No Pagination**: All articles are returned in a single response. For large datasets, this could be slow.

6. **Client-Side Search**: Search filtering is performed client-side after fetching all articles. For large datasets, this could be slow.

7. **Sidecar Merge Logic**: Review metadata from sidecar files is merged at the top level. Fields with the same name will be overwritten.

7. **Status Transition Validation**: Current implementation only validates status values, not valid state transitions.

## Assumptions

1. **JSONL Format**: Articles are stored one JSON object per line in `articles.jsonl`

2. **Sidecar Directory**: Review metadata is stored in `reviews/` directory with filenames matching `article_id.json`

3. **Schema Compliance**: Articles follow the `article-review/v0` schema defined in `../schemas/article-review-v0.schema.json`

4. **Local Development**: This dashboard is designed for local development and testing only.

5. **No External Dependencies**: Server uses only Node.js built-in modules.

6. **Port Configuration**: Server port is configurable via environment variable `PORT`, CLI flag `--port`, or defaults to 0 (random available port).

## Next Steps (v1)

- Enhanced category filtering based on report content
- Search functionality
- Export reports to PDF
- Print-friendly view
- More detailed status management
- Article review workflow automation
- Bulk status updates
- Authentication for multi-user access
- Database storage for better concurrency
- API documentation with OpenAPI/Swagger

## Support

For issues or questions, contact the Collector Foundry team.