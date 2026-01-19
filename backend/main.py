from fastapi import FastAPI, UploadFile, File, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sse_starlette.sse import EventSourceResponse
from pydantic import BaseModel
from typing import Optional, List
import pandas as pd
import anthropic
import httpx
import asyncio
import io
import json
import logging
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Scaling Social Proof Admin Campaigns API",
    description="AI-powered email classification, referral extraction, and lead enrichment",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Get API keys
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
EDULEAD_API_KEY = os.getenv("EDULEAD_API_KEY", "")

# Categories for email classification (based on Wayground hackathon requirements)
CATEGORIES = [
    "Complete Referral",      # Has referral with contact info (email/phone)
    "Incomplete Referral",    # Has referral but missing contact info
    "Direct Engagement",      # Teacher interested, asking questions, wants to discuss (no referral)
    "Not Interested",         # Declines, unsubscribe, no interest
    "Support Request",        # Technical issues, product support questions
    "Out of Office",          # Auto-reply, vacation, away message
    "Meeting Request",        # Wants to schedule a call or meeting
    "Follow Up Later",        # Interested but not now, check back later
    "Wrong Contact",          # Not the right person, wrong department
    "Miscellaneous Engagement" # Doesn't fit other categories
]

# Category descriptions for UI
CATEGORY_DESCRIPTIONS = {
    "Complete Referral": "Contains admin referral WITH contact info (email/phone provided)",
    "Incomplete Referral": "Contains admin referral but MISSING contact info (name only, no email/phone)",
    "Direct Engagement": "Teacher/recipient is interested, asking questions, wants to discuss (NOT providing a referral)",
    "Not Interested": "Explicitly declines, requests unsubscribe, or expresses no interest",
    "Support Request": "Asking for help with technical issues or product support",
    "Out of Office": "Automatic reply indicating person is away/on vacation",
    "Meeting Request": "Wants to schedule a call, demo, or meeting to discuss further",
    "Follow Up Later": "Interested but timing isn't right - asks to follow up later",
    "Wrong Contact": "Not the right person to contact, suggests contacting someone else (but not a referral)",
    "Miscellaneous Engagement": "Replies that don't fit cleanly into other categories"
}


# Pydantic models
class EmailInput(BaseModel):
    email_text: str
    sender_email: Optional[str] = None
    subject: Optional[str] = None
    company: Optional[str] = None


class ClassificationResult(BaseModel):
    category: str
    confidence: float
    reasoning: str


class EmailClassificationResponse(BaseModel):
    email_text: str
    sender_email: Optional[str] = None
    subject: Optional[str] = None
    company: Optional[str] = None
    classification: ClassificationResult


class ReferralInfo(BaseModel):
    full_name: Optional[str] = None
    title_role: Optional[str] = None
    organization: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    social_proof_quote: Optional[str] = None
    needs_manual_review: bool = False
    enrichment_status: str = "pending"


class ReferralExtractionResponse(BaseModel):
    original_email: str
    classification: str
    referrals: List[ReferralInfo]
    teacher_name: Optional[str] = None
    teacher_email: Optional[str] = None


class BulkClassificationRequest(BaseModel):
    emails: List[EmailInput]


class ExternalAPIConfig(BaseModel):
    api_url: str
    api_key: Optional[str] = None
    query_params: Optional[dict] = None


@app.on_event("startup")
async def startup_event():
    logger.info("=" * 50)
    logger.info("Starting Scaling Social Proof Admin Campaigns API")
    logger.info("=" * 50)
    if ANTHROPIC_API_KEY and ANTHROPIC_API_KEY != "your_api_key_here":
        logger.info("Anthropic API key is configured")
    else:
        logger.warning("WARNING: Anthropic API key is NOT configured!")
        logger.warning("Set ANTHROPIC_API_KEY in backend/.env file")


def get_claude_client():
    """Get Anthropic client"""
    if not ANTHROPIC_API_KEY or ANTHROPIC_API_KEY == "your_api_key_here":
        logger.error("Anthropic API key not configured")
        raise HTTPException(
            status_code=500,
            detail="Anthropic API key not configured. Please set ANTHROPIC_API_KEY in backend/.env file"
        )
    return anthropic.Anthropic(api_key=ANTHROPIC_API_KEY)


def classify_email_with_claude(email_text: str, subject: str = "", company: str = "") -> ClassificationResult:
    """Use Claude to classify email intent"""
    logger.info(f"Classifying email for company: {company[:50] if company else 'Unknown'}")

    client = get_claude_client()

    prompt = f"""You are an expert at classifying email replies from school teachers for Wayground's (formerly Quizizz) sales development team.

CONTEXT:
- Wayground runs email campaigns asking teachers to refer school administrators (principals, curriculum directors, etc.)
- Your job is to classify teacher email replies to help SDRs prioritize follow-ups
- The goal is to identify referrals, gauge interest, and route appropriately

CLASSIFY the email into ONE of these categories:

1. **Complete Referral** - Teacher provides a referral to an administrator WITH contact information
   - Must mention another person's name AND include email address or phone number
   - Examples: "Contact Dr. Smith at smith@school.edu", "Reach out to Jane at 555-1234"
   - Look for: name + email, name + phone, name + "you can reach them at"

2. **Incomplete Referral** - Teacher provides a referral but WITHOUT complete contact info
   - Mentions a person to contact but NO email or phone provided
   - Examples: "You should talk to our principal Dr. Johnson", "The curriculum director would be interested"
   - Look for: names, titles, roles without contact details

3. **Direct Engagement** - Teacher themselves is interested (NOT referring someone else)
   - Asking questions about the product, pricing, features
   - Wants to learn more, see a demo, or discuss options
   - Examples: "Tell me more about...", "How does this work?", "What's the pricing?"
   - NOT providing a referral to another person

4. **Not Interested** - Explicitly declining or opting out
   - Clear rejection or unsubscribe request
   - Examples: "No thanks", "Please remove me", "Not interested", "Stop emailing"
   - Also includes: "We already use a competitor", "We're not looking for this"

5. **Support Request** - Technical help or product support needed
   - Issues with existing account, login problems, bugs
   - Examples: "I can't log in", "The app isn't working", "Need help with my account"

6. **Out of Office** - Automatic away/vacation reply
   - Auto-generated messages about being unavailable
   - Look for: "out of office", "on vacation", "away from", "limited access to email"

7. **Meeting Request** - Wants to schedule a conversation
   - Asking to set up a call, demo, or meeting
   - Examples: "Can we schedule a call?", "Let's set up a time to talk"
   - Different from Direct Engagement - specifically requesting a meeting

8. **Follow Up Later** - Interested but not right now
   - Timing isn't right, budget cycles, ask to check back
   - Examples: "Reach out next semester", "We're in the middle of...", "Check back in January"

9. **Wrong Contact** - Not the right person (but NOT a referral)
   - Simply says they're not the right contact without suggesting who is
   - Examples: "I don't handle this", "Wrong department", "I'm just a teacher"
   - If they DO suggest someone else, that's an Incomplete Referral

10. **Miscellaneous Engagement** - Doesn't fit other categories
    - Replies that are unclear, off-topic, or ambiguous
    - Use this only when no other category clearly applies

EMAIL TO CLASSIFY:
Subject: {subject}
School/Organization: {company}

Email Body:
{email_text}

INSTRUCTIONS:
1. Read the entire email carefully
2. Look for key indicators of referrals (names, titles, contact info)
3. Determine the primary intent of the reply
4. If multiple intents exist, choose the most actionable one (referrals > engagement > other)
5. For referrals, check if contact info is provided to distinguish Complete vs Incomplete

Respond ONLY with valid JSON:
{{"category": "<one of the 10 categories exactly as written above>", "confidence": <0.0 to 1.0>, "reasoning": "<brief explanation of why this category, mention key phrases that indicated this>"}}"""

    try:
        message = client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=500,
            messages=[
                {"role": "user", "content": prompt}
            ]
        )

        response_text = message.content[0].text
        logger.info(f"Claude response: {response_text[:200]}")

        # Parse JSON response
        # Handle potential markdown code blocks
        if "```json" in response_text:
            response_text = response_text.split("```json")[1].split("```")[0]
        elif "```" in response_text:
            response_text = response_text.split("```")[1].split("```")[0]

        result = json.loads(response_text.strip())

        return ClassificationResult(
            category=result.get("category", "Miscellaneous Engagement"),
            confidence=float(result.get("confidence", 0.8)),
            reasoning=result.get("reasoning", "")
        )
    except json.JSONDecodeError as e:
        logger.error(f"JSON parse error: {e}")
        # Fallback: try to extract category from text
        for cat in CATEGORIES:
            if cat.lower() in response_text.lower():
                return ClassificationResult(
                    category=cat,
                    confidence=0.6,
                    reasoning="Extracted from non-JSON response"
                )
        return ClassificationResult(
            category="Miscellaneous Engagement",
            confidence=0.5,
            reasoning="Could not parse response"
        )
    except Exception as e:
        logger.error(f"Error calling Claude API: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error calling Claude API: {str(e)}")


def extract_referrals_with_claude(email_text: str, classification: str) -> List[ReferralInfo]:
    """Extract referral information from email using Claude"""
    logger.info(f"Extracting referrals from email classified as: {classification}")

    client = get_claude_client()

    prompt = f"""You are an expert at extracting referral information from email threads for a sales team.

The following email has been classified as: {classification}

Extract any referral information mentioned in the email. Look for:
1. Names of administrators, principals, directors, curriculum coordinators, or other contacts mentioned
2. Their job titles or roles
3. Their organization/school
4. Any email addresses or phone numbers mentioned
5. Any positive quotes or testimonials about the product (Wayground/Quizizz) - EXCLUDE negative or support-related language

Email Content:
{email_text}

Respond ONLY with valid JSON in this exact format:
{{"referrals": [{{"full_name": "<name or null>", "title_role": "<title or null>", "organization": "<org or null>", "email": "<email or null>", "phone": "<phone or null>", "social_proof_quote": "<positive quote or null>"}}], "teacher_name": "<referring teacher name or null>", "teacher_email": "<referring teacher email or null>"}}

If no referrals are found, return: {{"referrals": [], "teacher_name": null, "teacher_email": null}}"""

    try:
        message = client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=1000,
            messages=[
                {"role": "user", "content": prompt}
            ]
        )

        response_text = message.content[0].text
        logger.info(f"Claude extraction response: {response_text[:200]}")

        if "```json" in response_text:
            response_text = response_text.split("```json")[1].split("```")[0]
        elif "```" in response_text:
            response_text = response_text.split("```")[1].split("```")[0]

        result = json.loads(response_text.strip())
        referrals = []

        for ref in result.get("referrals", []):
            needs_review = not ref.get("email") and not ref.get("phone")
            referrals.append(ReferralInfo(
                full_name=ref.get("full_name"),
                title_role=ref.get("title_role"),
                organization=ref.get("organization"),
                email=ref.get("email"),
                phone=ref.get("phone"),
                social_proof_quote=ref.get("social_proof_quote"),
                needs_manual_review=needs_review,
                enrichment_status="complete" if ref.get("email") else "needs_enrichment"
            ))

        return referrals
    except Exception as e:
        logger.error(f"Error extracting referrals: {str(e)}")
        return []


async def enrich_with_edulead(name: str, organization: str = None, email: str = None, title: str = None) -> dict:
    """Enrich referral data using EduLead API - specialized for education contacts"""
    if not EDULEAD_API_KEY:
        logger.warning("EduLead API key not configured, skipping enrichment")
        return {"enriched": False, "reason": "API key not configured"}

    logger.info(f"Enriching with EduLead: {name} at {organization}")

    # Try multiple search strategies
    search_strategies = []

    # Strategy 1: Search by name + organization + title (most specific)
    if name and organization:
        query1 = [
            {"field": "name", "operator": "contains", "value": name},
            {"field": "institution.name", "operator": "contains", "value": organization},
            {"field": "emailVerificationStatus", "operator": "equals", "value": "valid"}
        ]
        search_strategies.append(("name+org", query1))

    # Strategy 2: Search by organization + title role (find decision makers at org)
    if organization and title:
        title_lower = title.lower()
        title_role = None
        if "superintendent" in title_lower:
            title_role = "superintendent"
        elif "principal" in title_lower:
            title_role = "principal"
        elif "director" in title_lower:
            title_role = "director"
        elif "coordinator" in title_lower:
            title_role = "coordinator"

        if title_role:
            query2 = [
                {"field": "institution.name", "operator": "contains", "value": organization},
                {"field": "titleRole", "operator": "equals", "value": title_role},
                {"field": "emailVerificationStatus", "operator": "equals", "value": "valid"}
            ]
            search_strategies.append(("org+title", query2))

    # Strategy 3: Search by name only (broadest)
    if name:
        # Try last name only if full name didn't work
        name_parts = name.strip().split()
        last_name = name_parts[-1] if len(name_parts) > 1 else name
        query3 = [
            {"field": "name", "operator": "contains", "value": last_name},
            {"field": "emailVerificationStatus", "operator": "equals", "value": "valid"}
        ]
        if title:
            title_lower = title.lower()
            if "superintendent" in title_lower:
                query3.append({"field": "titleRole", "operator": "equals", "value": "superintendent"})
            elif "principal" in title_lower:
                query3.append({"field": "titleRole", "operator": "equals", "value": "principal"})
            elif "director" in title_lower:
                query3.append({"field": "titleRole", "operator": "equals", "value": "director"})
        search_strategies.append(("lastname+title", query3))

    if not search_strategies:
        return {"enriched": False, "reason": "No search criteria provided"}

    try:
        async with httpx.AsyncClient() as client:
            # Try each search strategy until we find a match
            for strategy_name, query in search_strategies:
                logger.info(f"EduLead search strategy: {strategy_name}")

                response = await client.post(
                    f"https://api.getedulead.com/v3/people/search?key={EDULEAD_API_KEY}",
                    headers={"Content-Type": "application/json"},
                    json={
                        "query": query,
                        "page": 1,
                        "limit": 5,
                        "sortBy": "titleRank",
                        "sortDir": "desc"
                    },
                    timeout=30.0
                )

                # EduLead returns 201 for successful searches
                if response.status_code in [200, 201]:
                    data = response.json()
                    people = data.get("data", [])

                    if people and len(people) > 0:
                        # Get the best match (highest titleRank)
                        person = people[0]
                        institution = person.get("institution", {})

                        logger.info(f"EduLead enrichment successful ({strategy_name}) for {name}: found {person.get('name')}")
                        return {
                            "enriched": True,
                            "edulead_id": person.get("id"),
                            "first_name": person.get("firstName"),
                            "last_name": person.get("lastName"),
                            "full_name": person.get("name"),
                            "email": person.get("email"),
                            "phone": person.get("phone"),
                            "title": person.get("title"),
                            "title_role": person.get("titleRole"),
                            "title_area": person.get("titleArea"),
                            "title_rank": person.get("titleRank"),
                            "linkedin_url": person.get("linkedinUrl"),
                            "organization_name": institution.get("name"),
                            "organization_type": institution.get("type"),
                            "organization_website": institution.get("website"),
                            "city": institution.get("city"),
                            "state": institution.get("state"),
                            "nces_id": institution.get("ncesId"),
                            "labels": person.get("labels", []),
                            "email_verification": person.get("emailVerificationStatus"),
                            "matches_found": len(people),
                            "search_strategy": strategy_name
                        }
                    else:
                        logger.info(f"No match with strategy {strategy_name}, trying next...")
                        continue
                elif response.status_code == 429:
                    logger.warning("EduLead rate limit exceeded")
                    return {"enriched": False, "reason": "Rate limit exceeded - try again"}
                else:
                    logger.error(f"EduLead API error: {response.status_code} - {response.text}")
                    continue

                # Small delay between search attempts to respect rate limits
                await asyncio.sleep(0.1)

            # No matches found with any strategy
            logger.info(f"No EduLead match found for {name} at {organization} with any strategy")
            return {"enriched": False, "reason": "No match found in EduLead database"}

    except Exception as e:
        logger.error(f"EduLead enrichment error: {str(e)}")
        return {"enriched": False, "reason": str(e)}


# ==================== API Endpoints ====================

@app.get("/")
async def root():
    return {"message": "Salesforce Email Automation API", "version": "1.0.0"}


@app.get("/health")
@app.get("/api/v1/health")
async def health_check():
    return {
        "status": "healthy",
        "api_key_configured": bool(ANTHROPIC_API_KEY and ANTHROPIC_API_KEY != "your_api_key_here")
    }


@app.get("/api/v1/categories")
async def get_categories():
    """Get list of available classification categories"""
    return {
        "categories": CATEGORIES,
        "descriptions": CATEGORY_DESCRIPTIONS,
        "priority_order": [
            "Complete Referral",
            "Incomplete Referral",
            "Meeting Request",
            "Direct Engagement",
            "Follow Up Later",
            "Support Request",
            "Not Interested",
            "Wrong Contact",
            "Out of Office",
            "Miscellaneous Engagement"
        ],
        "actionable_categories": ["Complete Referral", "Incomplete Referral", "Meeting Request", "Direct Engagement"],
        "referral_categories": ["Complete Referral", "Incomplete Referral"]
    }


# ==================== Flow 1: Intent Classification ====================

@app.post("/api/v1/classify", response_model=EmailClassificationResponse)
async def classify_single_email(email: EmailInput):
    """Classify a single email reply into intent categories"""
    logger.info("=" * 40)
    logger.info("Received single email classification request")

    classification = classify_email_with_claude(
        email.email_text,
        email.subject or "",
        email.company or ""
    )

    logger.info(f"Classification result: {classification.category}")

    return EmailClassificationResponse(
        email_text=email.email_text,
        sender_email=email.sender_email,
        subject=email.subject,
        company=email.company,
        classification=classification
    )


@app.post("/api/v1/classify/bulk")
async def classify_bulk_emails(request: BulkClassificationRequest):
    """Classify multiple emails at once"""
    logger.info(f"Received bulk classification request for {len(request.emails)} emails")

    results = []
    for i, email in enumerate(request.emails):
        logger.info(f"Processing email {i + 1}/{len(request.emails)}")
        classification = classify_email_with_claude(
            email.email_text,
            email.subject or "",
            email.company or ""
        )
        results.append({
            "email_text": email.email_text[:500] + "..." if len(email.email_text) > 500 else email.email_text,
            "sender_email": email.sender_email,
            "subject": email.subject,
            "company": email.company,
            "classification": classification.category,
            "confidence": classification.confidence,
            "reasoning": classification.reasoning
        })

    return {"results": results, "total": len(results)}


@app.post("/api/v1/classify/csv")
async def classify_csv_file(file: UploadFile = File(...)):
    """Upload a CSV file and classify all emails"""
    logger.info("=" * 40)
    logger.info(f"Received CSV file: {file.filename}")

    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="File must be a CSV")

    contents = await file.read()
    logger.info(f"Read {len(contents)} bytes from file")

    try:
        df = pd.read_csv(io.BytesIO(contents))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error parsing CSV: {str(e)}")

    logger.info(f"Parsed CSV with {len(df)} rows")
    logger.info(f"Columns found: {list(df.columns)}")

    # Check for required columns
    if "Comments" not in df.columns:
        if "email_text" in df.columns:
            df["Comments"] = df["email_text"]
        else:
            raise HTTPException(
                status_code=400,
                detail=f"CSV must have 'Comments' or 'email_text' column. Found: {list(df.columns)}"
            )

    results = []
    total_rows = len(df)

    for idx, row in df.iterrows():
        email_text = str(row.get("Comments", ""))

        if not email_text or email_text == "nan" or len(email_text.strip()) < 10:
            continue

        subject = str(row.get("Subject", "")) if pd.notna(row.get("Subject")) else ""
        company = str(row.get("Company / Account", "")) if pd.notna(row.get("Company / Account")) else ""
        sender_email = str(row.get("Email", "")) if pd.notna(row.get("Email")) else ""
        date = str(row.get("Date", "")) if pd.notna(row.get("Date")) else ""
        contact = str(row.get("Contact", "")) if pd.notna(row.get("Contact")) else ""

        logger.info(f"Processing row {idx + 1}/{total_rows}: {company[:30] if company else 'Unknown'}")

        try:
            classification = classify_email_with_claude(email_text, subject, company)

            results.append({
                "row_index": int(idx),
                "date": date,
                "company": company,
                "contact": contact,
                "subject": subject,
                "sender_email": sender_email,
                "email_text": email_text[:500] + "..." if len(email_text) > 500 else email_text,
                "classification": classification.category,
                "confidence": classification.confidence,
                "reasoning": classification.reasoning
            })

            logger.info(f"Row {idx + 1} classified as: {classification.category}")

        except Exception as e:
            logger.error(f"Error processing row {idx + 1}: {str(e)}")
            results.append({
                "row_index": int(idx),
                "date": date,
                "company": company,
                "contact": contact,
                "subject": subject,
                "sender_email": sender_email,
                "email_text": email_text[:500] + "..." if len(email_text) > 500 else email_text,
                "classification": "Error",
                "confidence": 0,
                "reasoning": f"Error: {str(e)}"
            })

    logger.info(f"Completed processing {len(results)} emails")
    return {"results": results, "total": len(results)}


# ==================== Streaming Endpoints ====================

@app.post("/api/v1/classify/csv/stream")
async def classify_csv_file_stream(file: UploadFile = File(...)):
    """Upload a CSV file and stream classification results one by one"""
    logger.info("=" * 40)
    logger.info(f"Received CSV file for streaming: {file.filename}")

    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="File must be a CSV")

    contents = await file.read()

    try:
        df = pd.read_csv(io.BytesIO(contents))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error parsing CSV: {str(e)}")

    # Check for required columns
    if "Comments" not in df.columns:
        if "email_text" in df.columns:
            df["Comments"] = df["email_text"]
        else:
            raise HTTPException(
                status_code=400,
                detail=f"CSV must have 'Comments' or 'email_text' column. Found: {list(df.columns)}"
            )

    async def generate_events():
        total_rows = len(df)
        processed = 0

        # Send initial event with total count
        yield {
            "event": "start",
            "data": json.dumps({"total": total_rows, "message": f"Starting to process {total_rows} emails..."})
        }

        for idx, row in df.iterrows():
            email_text = str(row.get("Comments", ""))

            if not email_text or email_text == "nan" or len(email_text.strip()) < 10:
                continue

            subject = str(row.get("Subject", "")) if pd.notna(row.get("Subject")) else ""
            company = str(row.get("Company / Account", "")) if pd.notna(row.get("Company / Account")) else ""
            sender_email = str(row.get("Email", "")) if pd.notna(row.get("Email")) else ""
            date = str(row.get("Date", "")) if pd.notna(row.get("Date")) else ""
            contact = str(row.get("Contact", "")) if pd.notna(row.get("Contact")) else ""

            try:
                classification = classify_email_with_claude(email_text, subject, company)

                result = {
                    "row_index": int(idx),
                    "date": date,
                    "company": company,
                    "contact": contact,
                    "subject": subject,
                    "sender_email": sender_email,
                    "email_text": email_text[:500] + "..." if len(email_text) > 500 else email_text,
                    "classification": classification.category,
                    "confidence": classification.confidence,
                    "reasoning": classification.reasoning
                }

                processed += 1

                yield {
                    "event": "result",
                    "data": json.dumps({
                        "result": result,
                        "processed": processed,
                        "total": total_rows
                    })
                }

            except Exception as e:
                logger.error(f"Error processing row {idx + 1}: {str(e)}")
                processed += 1

                yield {
                    "event": "result",
                    "data": json.dumps({
                        "result": {
                            "row_index": int(idx),
                            "date": date,
                            "company": company,
                            "contact": contact,
                            "subject": subject,
                            "sender_email": sender_email,
                            "email_text": email_text[:500] + "..." if len(email_text) > 500 else email_text,
                            "classification": "Error",
                            "confidence": 0,
                            "reasoning": f"Error: {str(e)}"
                        },
                        "processed": processed,
                        "total": total_rows
                    })
                }

            # Small delay to prevent overwhelming the client
            await asyncio.sleep(0.1)

        # Send completion event
        yield {
            "event": "complete",
            "data": json.dumps({"processed": processed, "total": total_rows, "message": "Processing complete!"})
        }

    return EventSourceResponse(generate_events())


@app.post("/api/v1/extract-referrals/stream")
async def extract_referrals_stream(emails: List[dict]):
    """Stream referral extraction results one by one"""
    logger.info(f"Received streaming extraction request for {len(emails)} emails")

    async def generate_events():
        total = len(emails)
        processed = 0

        yield {
            "event": "start",
            "data": json.dumps({"total": total, "message": f"Starting to extract referrals from {total} emails..."})
        }

        for i, email_data in enumerate(emails):
            email_text = email_data.get("email_text", "")
            classification = email_data.get("classification", "Referral")

            if classification.lower() in ["referral", "complete referral", "incomplete referral"]:
                try:
                    referrals = extract_referrals_with_claude(email_text, classification)
                    processed += 1

                    yield {
                        "event": "result",
                        "data": json.dumps({
                            "result": {
                                "original_email": email_text[:500] + "..." if len(email_text) > 500 else email_text,
                                "classification": classification,
                                "referrals": [r.model_dump() for r in referrals]
                            },
                            "processed": processed,
                            "total": total
                        })
                    }
                except Exception as e:
                    logger.error(f"Error extracting from email {i + 1}: {str(e)}")
                    processed += 1

                    yield {
                        "event": "error",
                        "data": json.dumps({
                            "error": str(e),
                            "processed": processed,
                            "total": total
                        })
                    }

                await asyncio.sleep(0.1)

        yield {
            "event": "complete",
            "data": json.dumps({"processed": processed, "total": total, "message": "Extraction complete!"})
        }

    return EventSourceResponse(generate_events())


# ==================== STREAMLINED FLOW: Classify -> Extract -> Enrich ====================

@app.post("/api/v1/process-leads/stream")
async def process_leads_stream(file: UploadFile = File(...)):
    """
    Streamlined endpoint that:
    1. Classifies all emails
    2. Extracts referrals from referral-classified emails
    3. Enriches referral data using Apollo API
    4. Returns complete enriched leads
    """
    logger.info("=" * 50)
    logger.info("STREAMLINED FLOW: Starting full lead processing pipeline")
    logger.info("=" * 50)

    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="File must be a CSV")

    contents = await file.read()

    try:
        df = pd.read_csv(io.BytesIO(contents))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error parsing CSV: {str(e)}")

    # Check for required columns
    if "Comments" not in df.columns:
        if "email_text" in df.columns:
            df["Comments"] = df["email_text"]
        else:
            raise HTTPException(
                status_code=400,
                detail=f"CSV must have 'Comments' or 'email_text' column. Found: {list(df.columns)}"
            )

    async def generate_events():
        total_rows = len(df)
        classified_count = 0
        referral_count = 0
        enriched_count = 0
        all_enriched_leads = []

        # Phase 1: Classification
        yield {
            "event": "phase",
            "data": json.dumps({
                "phase": "classification",
                "message": f"Phase 1: Classifying {total_rows} emails...",
                "total": total_rows
            })
        }

        referral_emails = []

        for idx, row in df.iterrows():
            email_text = str(row.get("Comments", ""))

            if not email_text or email_text == "nan" or len(email_text.strip()) < 10:
                continue

            subject = str(row.get("Subject", "")) if pd.notna(row.get("Subject")) else ""
            company = str(row.get("Company / Account", "")) if pd.notna(row.get("Company / Account")) else ""
            sender_email = str(row.get("Email", "")) if pd.notna(row.get("Email")) else ""
            date = str(row.get("Date", "")) if pd.notna(row.get("Date")) else ""
            contact = str(row.get("Contact", "")) if pd.notna(row.get("Contact")) else ""

            try:
                classification = classify_email_with_claude(email_text, subject, company)
                classified_count += 1

                result = {
                    "row_index": int(idx),
                    "date": date,
                    "company": company,
                    "contact": contact,
                    "subject": subject,
                    "sender_email": sender_email,
                    "email_text": email_text,
                    "classification": classification.category,
                    "confidence": classification.confidence,
                    "reasoning": classification.reasoning
                }

                # Check if it's a referral
                if classification.category.lower() in ["complete referral", "incomplete referral"]:
                    referral_emails.append(result)
                    referral_count += 1

                yield {
                    "event": "classified",
                    "data": json.dumps({
                        "result": {
                            **result,
                            "email_text": email_text[:300] + "..." if len(email_text) > 300 else email_text
                        },
                        "classified": classified_count,
                        "referrals_found": referral_count,
                        "total": total_rows
                    })
                }

            except Exception as e:
                logger.error(f"Error classifying row {idx + 1}: {str(e)}")
                classified_count += 1

            await asyncio.sleep(0.05)

        # Phase 2: Referral Extraction
        yield {
            "event": "phase",
            "data": json.dumps({
                "phase": "extraction",
                "message": f"Phase 2: Extracting referrals from {referral_count} emails...",
                "total": referral_count
            })
        }

        extracted_referrals = []
        extraction_count = 0

        for email_data in referral_emails:
            try:
                referrals = extract_referrals_with_claude(
                    email_data["email_text"],
                    email_data["classification"]
                )
                extraction_count += 1

                for ref in referrals:
                    extracted_referrals.append({
                        "source_email": email_data,
                        "referral": ref
                    })

                yield {
                    "event": "extracted",
                    "data": json.dumps({
                        "source_company": email_data["company"],
                        "referrals_extracted": len(referrals),
                        "extracted": extraction_count,
                        "total": referral_count
                    })
                }

            except Exception as e:
                logger.error(f"Error extracting referrals: {str(e)}")
                extraction_count += 1

            await asyncio.sleep(0.05)

        # Phase 3: EduLead Enrichment
        yield {
            "event": "phase",
            "data": json.dumps({
                "phase": "enrichment",
                "message": f"Phase 3: Enriching {len(extracted_referrals)} referrals with EduLead...",
                "total": len(extracted_referrals)
            })
        }

        for i, item in enumerate(extracted_referrals):
            ref = item["referral"]
            source = item["source_email"]

            # Try to enrich with EduLead
            enrichment = await enrich_with_edulead(
                name=ref.full_name,
                organization=ref.organization or source["company"],
                email=ref.email,
                title=ref.title_role
            )

            # Build complete enriched lead record
            enriched_lead = {
                # Source information
                "source_date": source["date"],
                "source_company": source["company"],
                "source_contact": source["contact"],
                "source_email": source["sender_email"],
                "source_subject": source["subject"],
                "classification": source["classification"],
                "confidence": source["confidence"],

                # Extracted referral info
                "referral_name": ref.full_name,
                "referral_title": ref.title_role,
                "referral_organization": ref.organization,
                "referral_email_extracted": ref.email,
                "referral_phone_extracted": ref.phone,
                "social_proof_quote": ref.social_proof_quote,

                # EduLead enriched data
                "enriched": enrichment.get("enriched", False),
                "edulead_email": enrichment.get("email"),
                "edulead_phone": enrichment.get("phone"),
                "edulead_title": enrichment.get("title"),
                "edulead_title_role": enrichment.get("title_role"),
                "edulead_linkedin": enrichment.get("linkedin_url"),
                "edulead_organization": enrichment.get("organization_name"),
                "edulead_org_type": enrichment.get("organization_type"),
                "edulead_website": enrichment.get("organization_website"),
                "edulead_city": enrichment.get("city"),
                "edulead_state": enrichment.get("state"),
                "edulead_nces_id": enrichment.get("nces_id"),
                "email_verified": enrichment.get("email_verification"),

                # Final combined data (prefer EduLead if available)
                "final_name": enrichment.get("full_name") or ref.full_name,
                "final_email": enrichment.get("email") or ref.email,
                "final_phone": enrichment.get("phone") or ref.phone,
                "final_title": enrichment.get("title") or ref.title_role,
                "final_organization": enrichment.get("organization_name") or ref.organization or source["company"],
                "final_linkedin": enrichment.get("linkedin_url"),

                # Status
                "enrichment_status": "complete" if enrichment.get("enriched") else "partial",
                "needs_review": not (enrichment.get("email") or ref.email)
            }

            all_enriched_leads.append(enriched_lead)
            enriched_count += 1

            yield {
                "event": "enriched",
                "data": json.dumps({
                    "lead": enriched_lead,
                    "enriched": enriched_count,
                    "total": len(extracted_referrals)
                })
            }

            await asyncio.sleep(0.1)  # Rate limiting for Apollo API

        # Final completion
        yield {
            "event": "complete",
            "data": json.dumps({
                "message": "Processing complete!",
                "summary": {
                    "total_emails": total_rows,
                    "classified": classified_count,
                    "referrals_found": referral_count,
                    "leads_extracted": len(extracted_referrals),
                    "leads_enriched": enriched_count,
                    "fully_enriched": len([l for l in all_enriched_leads if l["enriched"]]),
                    "needs_review": len([l for l in all_enriched_leads if l["needs_review"]])
                },
                "leads": all_enriched_leads
            })
        }

    return EventSourceResponse(generate_events())


@app.post("/api/v1/enrich-referral")
async def enrich_single_referral(
    name: str,
    organization: str = None,
    email: str = None,
    title: str = None
):
    """Enrich a single referral using EduLead API"""
    result = await enrich_with_edulead(name, organization, email, title)
    return result


# ==================== Flow 2: Referral Extraction ====================

@app.post("/api/v1/extract-referrals", response_model=ReferralExtractionResponse)
async def extract_referrals(email: EmailInput, classification: str = Query(default="Referral")):
    """Extract referral information from an email"""
    logger.info("=" * 40)
    logger.info("Received referral extraction request")

    referrals = extract_referrals_with_claude(email.email_text, classification)

    return ReferralExtractionResponse(
        original_email=email.email_text,
        classification=classification,
        referrals=referrals
    )


@app.post("/api/v1/extract-referrals/bulk")
async def extract_referrals_bulk(emails: List[dict]):
    """Extract referrals from multiple classified emails"""
    logger.info(f"Received bulk extraction request for {len(emails)} emails")

    results = []
    for i, email_data in enumerate(emails):
        email_text = email_data.get("email_text", "")
        classification = email_data.get("classification", "Referral")

        if classification.lower() in ["referral", "complete referral", "incomplete referral"]:
            logger.info(f"Extracting referrals from email {i + 1}/{len(emails)}")
            referrals = extract_referrals_with_claude(email_text, classification)
            results.append({
                "original_email": email_text[:500] + "..." if len(email_text) > 500 else email_text,
                "classification": classification,
                "referrals": [r.model_dump() for r in referrals]
            })

    return {"results": results, "total": len(results)}


# ==================== Export Endpoints ====================

@app.post("/api/v1/export/csv")
async def export_to_csv(data: List[dict]):
    """Export classification results to CSV"""
    logger.info(f"Exporting {len(data)} records to CSV")

    df = pd.DataFrame(data)
    output = io.StringIO()
    df.to_csv(output, index=False)
    output.seek(0)

    return StreamingResponse(
        io.BytesIO(output.getvalue().encode()),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=classified_emails.csv"}
    )


@app.post("/api/v1/export/excel")
async def export_to_excel(data: List[dict]):
    """Export classification results to Excel"""
    logger.info(f"Exporting {len(data)} records to Excel")

    df = pd.DataFrame(data)
    output = io.BytesIO()

    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, index=False, sheet_name='Classified Emails')
    output.seek(0)

    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=classified_emails.xlsx"}
    )


# ==================== External API Integration ====================

@app.post("/api/v1/fetch-external")
async def fetch_from_external_api(config: ExternalAPIConfig):
    """Fetch emails from an external API (Metabase, etc.)"""
    import httpx

    logger.info(f"Fetching from external API: {config.api_url}")

    headers = {}
    if config.api_key:
        headers["Authorization"] = f"Bearer {config.api_key}"
        headers["X-API-Key"] = config.api_key

    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                config.api_url,
                headers=headers,
                params=config.query_params,
                timeout=30.0
            )
            response.raise_for_status()
            return response.json()
    except httpx.HTTPError as e:
        logger.error(f"External API error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch from external API: {str(e)}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
