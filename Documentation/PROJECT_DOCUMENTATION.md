# Scaling Social Proof Admin Campaigns

## Project Overview

An AI-powered email automation system for Wayground (formerly Quizizz) that processes teacher email replies to extract referrals, enrich contact data, and prepare leads for Salesforce. The goal is to **save ~300 SDR hours in Q1** by automating the manual process of interpreting replies, extracting referrals, and enriching contact information.

### Business Context
- Teacher-driven referrals are one of Wayground's most effective acquisition channels
- Goal: Triple referred-admin volume while doubling conversion (6x improvement)
- Email-based referral campaigns will account for 30-50% of H1 referred admin volume
- Currently requires heavy manual SDR effort to process

---

## Project Structure

```
Salesforce-automation/
├── backend/                          # FastAPI Backend
│   ├── main.py                       # Main API application (1197 lines)
│   ├── config.py                     # Configuration settings
│   ├── requirements.txt              # Python dependencies
│   ├── .env                          # Environment variables (API keys)
│   └── venv/                         # Python virtual environment
│
├── frontend/                         # React Frontend
│   ├── src/
│   │   ├── App.jsx                   # Main app with navigation
│   │   ├── main.jsx                  # React entry point
│   │   ├── index.css                 # Tailwind CSS styles
│   │   ├── pages/
│   │   │   ├── LeadProcessor.jsx     # Streamlined 3-phase processor
│   │   │   ├── IntentClassification.jsx  # Email classification UI
│   │   │   └── ReferralExtraction.jsx    # Referral extraction UI
│   │   ├── components/
│   │   │   ├── CategoryBadge.jsx     # Classification category badges
│   │   │   ├── ConfidenceBar.jsx     # Confidence score display
│   │   │   ├── ErrorAlert.jsx        # Error message component
│   │   │   ├── LoadingSpinner.jsx    # Loading indicator
│   │   │   └── ProgressBar.jsx       # Processing progress bar
│   │   └── services/
│   │       └── api.js                # API client with streaming support
│   ├── package.json                  # Node.js dependencies
│   ├── vite.config.js                # Vite build configuration
│   ├── tailwind.config.js            # Tailwind CSS configuration
│   └── postcss.config.js             # PostCSS configuration
│
├── Test Data/
│   ├── Test-8-emails.csv             # 8 sample emails for quick testing
│   ├── test_50_emails.csv            # 50 sample emails
│   ├── Reply Categorization Samples - Labeled.csv      # Labeled training data
│   └── Reply Categorization Samples - Unlabeled.csv    # Full dataset (1786 emails)
│
├── Documentation/
│   ├── PROJECT_STATUS_AND_REQUIREMENTS.txt  # Status and requirements
│   ├── AI hackathon - Scaling social proof admin campaigns.txt  # Original requirements
│   └── presentation.html             # Project presentation
│
└── README.md                         # Quick start guide
```

---

## What Has Been Implemented

### ✅ Backend (FastAPI)

#### Core AI Functions
| Function | Description | Status |
|----------|-------------|--------|
| `classify_email_with_claude()` | Classifies emails into 10 intent categories using Claude Sonnet | ✅ Complete |
| `extract_referrals_with_claude()` | Extracts referral info (name, title, org, email, phone, quotes) | ✅ Complete |
| `enrich_with_edulead()` | Enriches contacts using EduLead API with multiple search strategies | ✅ Complete |

#### API Endpoints

**Health & Utility**
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check |
| `/api/v1/health` | GET | Health check (versioned) |
| `/api/v1/categories` | GET | Get classification categories |

**Flow 1: Intent Classification**
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/classify` | POST | Classify single email |
| `/api/v1/classify/bulk` | POST | Classify multiple emails |
| `/api/v1/classify/csv` | POST | Upload & classify CSV file |
| `/api/v1/classify/csv/stream` | POST | Upload & stream classification results (SSE) |

**Flow 2: Referral Extraction**
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/extract-referrals` | POST | Extract referrals from single email |
| `/api/v1/extract-referrals/bulk` | POST | Extract from multiple emails |
| `/api/v1/extract-referrals/stream` | POST | Stream extraction results (SSE) |

**Streamlined Pipeline**
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/process-leads/stream` | POST | Full pipeline: Classify → Extract → Enrich (SSE) |
| `/api/v1/enrich-referral` | POST | Enrich single referral with EduLead |

**Export**
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/export/csv` | POST | Export results to CSV |
| `/api/v1/export/excel` | POST | Export results to Excel |

**External Integration**
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/fetch-external` | POST | Fetch from external API (Metabase) |

#### Classification Categories (10 total)
1. **Complete Referral** - Has admin referral WITH contact info (email/phone)
2. **Incomplete Referral** - Has admin referral but MISSING contact info
3. **Direct Engagement** - Teacher interested, asking questions (no referral)
4. **Not Interested** - Declines, unsubscribe, no interest
5. **Support Request** - Technical issues, product support
6. **Out of Office** - Auto-reply, vacation message
7. **Meeting Request** - Wants to schedule call/meeting
8. **Follow Up Later** - Interested but not now
9. **Wrong Contact** - Not the right person
10. **Miscellaneous Engagement** - Doesn't fit other categories

### ✅ Frontend (React + Tailwind)

#### Pages
| Page | Route | Description |
|------|-------|-------------|
| Lead Processor | `/` | Streamlined 3-phase pipeline (main page) |
| Intent Classification | `/classify` | Individual email classification with filtering |
| Referral Extraction | `/referrals` | Extract referrals from classified emails |

#### Features
- Real-time streaming results using Server-Sent Events (SSE)
- Progress tracking for each processing phase
- Filter results by category
- Sort by any column
- Download as CSV or Excel
- Spreadsheet view modal
- Category badges with color coding
- Confidence bars
- Error handling and display

### ✅ Technical Infrastructure
- FastAPI with async support
- SSE streaming for real-time updates
- React 18 with Vite
- Tailwind CSS for styling
- Axios for API calls
- Claude Sonnet (claude-sonnet-4-20250514) for AI
- EduLead API for data enrichment
- Pandas for CSV/Excel processing

---

## What Needs to Be Implemented

### 🔴 Priority 1: Salesforce Integration (HIGH)

**Estimated Effort: 2-3 days once credentials received**

#### Required Features
1. **Read Lead/Contact Data**
   - Query existing leads by email
   - Duplicate detection before creating new leads

2. **Write Classification Results**
   - Populate `Reply_Categorization__c` field on Lead object
   - Match by teacher email address

3. **Create New Leads from Referrals**
   - Create Lead records for extracted referrals
   - Populate fields: Name, Title, Email, Phone, Organization
   - Set Lead Source, Status, Owner

4. **Update Existing Leads**
   - Write `Social_Proof__c` field with testimonial quotes
   - Update verified job titles from enrichment
   - Log `AI_Processed_Date__c`

#### Required Salesforce Configuration
```
Custom Fields to Create:
- Lead.Reply_Categorization__c (Picklist)
- Lead.Social_Proof__c (Long Text Area)
- Lead.Referral_Source_Email__c (Email)
- Lead.AI_Processed_Date__c (Date/Time)
```

#### Required Credentials
- Salesforce Instance URL
- Client ID (Consumer Key)
- Client Secret (Consumer Secret)
- Username + Password + Security Token

---

### 🟡 Priority 2: Metabase Integration (MEDIUM)

**Estimated Effort: 1-2 days once access received**

#### Required Features
1. **Connect to Metabase API**
   - Fetch email reply data automatically
   - No more manual CSV uploads

2. **Query Email Data**
   - Filter by `lead_source_detail`
   - Get email threads with replies

3. **Schedule Processing**
   - Daily/weekly automated runs
   - Process new emails since last run

#### Data Sources (from BigQuery)
- `quizizz-org.clean.salesforce_contact`
- `quizizz-org.clean.salesforce_lead`
- `quizizz-org.clean.salesforce_task`
- `quizizz-org.clean.outreach_task`

---

### 🟡 Priority 3: Additional Enrichment (MEDIUM)

**Estimated Effort: 1-2 days**

#### Current: EduLead API
- Specialized for education contacts
- Searches by name + organization + title
- Returns verified email, phone, LinkedIn, NCES ID

#### Potential Additional Sources
- Clearbit (company enrichment)
- Hunter.io (email finding)
- Apollo.io (contact data)
- ZoomInfo (B2B data)
- LinkedIn Sales Navigator API

---

### 🟢 Priority 4: Workflow Automation (LOW for MVP)

**Estimated Effort: 2-3 days**

#### Required Features
1. **48-Hour Delay Workflow**
   - Between Flow 1 & Flow 2
   - Allow time for teacher testimonial gathering

2. **Outreach.io Integration**
   - Auto-sequence referring teachers
   - Request testimonials and social proof

3. **Scheduling**
   - Cron jobs for daily processing
   - Batch processing of new emails

4. **Notifications**
   - Email alerts on completion
   - Error notifications

---

## Implementation Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        CURRENT IMPLEMENTATION                           │
└─────────────────────────────────────────────────────────────────────────┘

┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   UPLOAD     │────▶│   CLASSIFY   │────▶│   EXTRACT    │────▶│   ENRICH     │
│   CSV File   │     │   (Claude)   │     │  Referrals   │     │  (EduLead)   │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
                            │                    │                     │
                            ▼                    ▼                     ▼
                     10 Categories        Name, Title,          Email, Phone,
                     + Confidence         Org, Quote            LinkedIn, NCES
                                                                       │
                                                                       ▼
                                                              ┌──────────────┐
                                                              │   DOWNLOAD   │
                                                              │  CSV/Excel   │
                                                              └──────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                        FUTURE IMPLEMENTATION                            │
└─────────────────────────────────────────────────────────────────────────┘

┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   METABASE   │────▶│   CLASSIFY   │────▶│  SALESFORCE  │────▶│   OUTREACH   │
│  Auto-fetch  │     │   (Claude)   │     │   Write      │     │   Sequence   │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
      │                                          │                     │
      │                                          │                     │
      │              ┌─────────────────────────────────────┐          │
      │              │         48 HOUR DELAY               │          │
      │              └─────────────────────────────────────┘          │
      │                                          │                     │
      ▼                                          ▼                     ▼
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Email      │────▶│   EXTRACT    │────▶│   ENRICH     │────▶│  SALESFORCE  │
│   Replies    │     │  Referrals   │     │   Contacts   │     │ Create Leads │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
```

---

## How to Run

### Backend
```bash
cd backend
source venv/bin/activate  # or: venv\Scripts\activate (Windows)
uvicorn main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Environment Variables (backend/.env)
```env
ANTHROPIC_API_KEY=your_anthropic_api_key
EDULEAD_API_KEY=your_edulead_api_key
```

### Access
- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs

---

## CSV File Format

### Required Column
- `Comments` or `email_text` - The email content to process

### Optional Columns (enhance results)
- `Subject` - Email subject line
- `Company / Account` - School/organization name
- `Email` - Sender email address
- `Date` - Email date
- `Contact` - Contact name

---

## Tech Stack

| Component | Technology |
|-----------|------------|
| Backend | Python 3.11, FastAPI, Uvicorn |
| Frontend | React 18, Vite, Tailwind CSS |
| AI | Anthropic Claude Sonnet (claude-sonnet-4-20250514) |
| Enrichment | EduLead API |
| Streaming | Server-Sent Events (SSE) |
| Export | Pandas, OpenPyXL |

---

## Dependencies

### Backend (requirements.txt)
```
fastapi==0.109.0
uvicorn==0.27.0
anthropic==0.45.0
pandas==2.2.0
openpyxl==3.1.2
python-multipart==0.0.9
pydantic==2.6.0
pydantic-settings==2.1.0
httpx==0.26.0
python-dotenv==1.0.0
sse-starlette==1.8.2
```

### Frontend (package.json)
```json
{
  "react": "^18.2.0",
  "react-dom": "^18.2.0",
  "react-router-dom": "^6.22.0",
  "axios": "^1.6.7",
  "lucide-react": "^0.330.0"
}
```

---

## Action Items for Full Implementation

### For Sales Team
1. Provide Salesforce API credentials
2. Specify Lead owner for new referral leads
3. Define duplicate detection rules
4. Specify Lead Status for referrals
5. Create required custom fields in Salesforce

### For Data Team
1. Provide Metabase API access
2. Identify query containing email reply data
3. Provide BigQuery access if needed

### For IT/Security
1. Define deployment environment
2. Specify IP whitelisting requirements
3. Define authentication requirements for dashboard

### For Management
1. Choose data enrichment tool (or budget for new one)
2. Confirm Outreach.io integration requirements
3. Set target go-live date

---

## Contact & Support

- Backend logs: Port 8000 console output
- Frontend: http://localhost:3000
- API Documentation: http://localhost:8000/docs

---

*Last Updated: January 16, 2026*
