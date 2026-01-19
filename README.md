# Wayground Email Automation System

AI-powered email classification and referral extraction for Wayground's sales team.

## Overview

This system automates the processing of teacher referral email replies using Claude AI:

- **Flow 1: Intent Classification** - Categorize email replies into: Referral, Direct Engagement, Not Interested, Support Request, Out of Office, Miscellaneous Engagement
- **Flow 2: Referral Extraction** - Extract contact information and social proof quotes from referral emails

## Quick Start

### Prerequisites

- Python 3.10+
- Node.js 18+
- Anthropic API key

### Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Create .env file with your API key
cp .env.example .env
# Edit .env and add your ANTHROPIC_API_KEY

# Run the server
uvicorn main:app --reload --port 8000
```

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Run development server
npm run dev
```

The frontend will be available at http://localhost:3000

## API Endpoints

### Flow 1: Intent Classification

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/classify` | POST | Classify a single email |
| `/api/v1/classify/bulk` | POST | Classify multiple emails |
| `/api/v1/classify/csv` | POST | Upload and classify CSV file |

### Flow 2: Referral Extraction

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/extract-referrals` | POST | Extract referrals from single email |
| `/api/v1/extract-referrals/bulk` | POST | Extract from multiple emails |

### Export & Utilities

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/export/csv` | POST | Export results to CSV |
| `/api/v1/export/excel` | POST | Export results to Excel |
| `/api/v1/fetch-external` | POST | Fetch emails from external API |
| `/api/v1/categories` | GET | Get list of categories |

## CSV File Format

### Input CSV (for classification)

Expected columns:
- `Comments` - The email thread text (required)
- `Subject` - Email subject (optional)
- `Company / Account` - Company name (optional)
- `Email` - Sender email (optional)
- `Date` - Date received (optional)

### Output CSV (classification results)

- `row_index` - Original row number
- `date` - Date from input
- `company` - Company name
- `contact` - Contact name
- `subject` - Email subject
- `sender_email` - Sender's email
- `email_text` - Email content (truncated)
- `classification` - Category assigned
- `confidence` - Confidence score (0-1)
- `reasoning` - AI reasoning

## Classification Categories

1. **Referral** - Mentions another administrator/person to contact
2. **Direct Engagement** - Interested, asking questions (no referral)
3. **Not Interested** - Explicitly declines
4. **Support Request** - Technical help needed
5. **Out of Office** - Automatic away message
6. **Miscellaneous Engagement** - Doesn't fit other categories

## Architecture

```
salesforce-automation/
├── backend/
│   ├── main.py           # FastAPI application
│   ├── config.py         # Configuration settings
│   ├── requirements.txt  # Python dependencies
│   └── .env.example      # Environment template
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── IntentClassification.jsx
│   │   │   └── ReferralExtraction.jsx
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `ANTHROPIC_API_KEY` | Your Anthropic API key | Yes |
| `METABASE_API_URL` | Metabase API endpoint | No |
| `METABASE_API_KEY` | Metabase API key | No |
| `SALESFORCE_CLIENT_ID` | Salesforce OAuth client ID | No |
| `SALESFORCE_CLIENT_SECRET` | Salesforce OAuth secret | No |
| `SALESFORCE_INSTANCE_URL` | Salesforce instance URL | No |

## Usage Workflow

### Hackathon Demo Flow

1. **Upload Raw Emails**: Go to "Intent Classification" page
2. **Upload CSV**: Use the CSV Upload tab to upload your unlabeled emails
3. **Review Results**: See classification results in the table
4. **Download**: Export classified emails as CSV or Excel
5. **Extract Referrals**: Go to "Referral Extraction" page
6. **Upload Classified CSV**: Upload the classified CSV (only Referrals processed)
7. **Review Referrals**: See extracted contact info and social proof
8. **Export**: Download referrals for Salesforce import

## API Usage Examples

### Classify Single Email

```bash
curl -X POST http://localhost:8000/api/v1/classify \
  -H "Content-Type: application/json" \
  -d '{
    "email_text": "The point of contact on my campus will be Mr. Ryan March.",
    "subject": "Re: Teachers Hitting Limits",
    "company": "Miramar High"
  }'
```

### Extract Referrals

```bash
curl -X POST "http://localhost:8000/api/v1/extract-referrals?classification=Referral" \
  -H "Content-Type: application/json" \
  -d '{
    "email_text": "Contact Mr. Ryan March at ryan.march@school.edu"
  }'
```

## SDR Time Savings

Estimated Q1 savings: **300 hours**

- Automated intent categorization
- Automated referral extraction
- Automated social proof capture
- Reduced manual data entry

## Future Enhancements

- Direct Salesforce integration for lead creation/updates
- Outreach.io integration for automatic sequencing
- Data enrichment via external APIs (Clearbit, Apollo)
- Batch processing scheduler
- Analytics dashboard
