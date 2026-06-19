/*  ═══════════════════════════════════════════════════════════════
    LeaseReader — Express Backend Server
    AI-Powered Rental Agreement Analyser for Bangalore Tenants
    ═══════════════════════════════════════════════════════════════ */

require('dotenv').config();
const express       = require('express');
const cors          = require('cors');
const helmet        = require('helmet');
const morgan        = require('morgan');
const rateLimit     = require('express-rate-limit');
const multer        = require('multer');
const path          = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

/* ──────────── MIDDLEWARE ──────────── */
app.use(morgan('dev'));
app.use(cors());
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

/* Serve static frontend */
app.use(express.static(path.join(__dirname, 'public')));

/* Rate limiter for API */
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,     // 1 minute
  max: 15,                 // 15 requests per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment before trying again.' }
});

/* File upload (for PDF) */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },  // 10 MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Only PDF files are allowed'));
  }
});

/* ──────────── GEMINI SYSTEM PROMPT ──────────── */
const SYSTEM_PROMPT = `You are a legal assistant specialising in Karnataka Rent Control Act and Indian tenancy law. Analyse this rental agreement and return a JSON response with this exact structure: { "riskScore": number 0-100, "summary": "string (2 sentences plain English)", "redFlags": [ { "title": "string", "detail": "string", "severity": "high"|"medium"|"low" } ], "missingClauses": [ "string" ], "tenantRights": [ "string" ], "overallVerdict": "Safe to sign"|"Sign with caution"|"Do not sign", "keyTerms": { "rentAmount": "string or null", "deposit": "string or null", "lockInPeriod": "string or null", "noticePeriod": "string or null", "agreementDuration": "string or null", "maintenanceCharges": "string or null" }, "clauseBreakdown": [ { "clause": "string", "status": "fair"|"unfair"|"neutral", "explanation": "string" } ] }

Important rules:
- Return ONLY valid JSON, no markdown, no code fences, no explanation text
- Severity must be exactly "high", "medium", or "low"
- overallVerdict must be exactly one of: "Safe to sign", "Sign with caution", "Do not sign"
- riskScore: 0 means zero risk, 100 means extremely risky for the tenant
- Be thorough: check for unfair lock-in periods, excessive deposits (more than 10 months is a red flag in Bangalore), one-sided termination clauses, missing maintenance responsibilities, illegal deductions, painting/repair clauses that violate tenant rights under Karnataka law
- Always include at least 4 tenant rights relevant to the agreement
- If a clause is missing that should be present in a standard Bangalore rental agreement, list it in missingClauses
- For clauseBreakdown, analyse at least 5 key clauses from the agreement
- For keyTerms, extract the actual values from the agreement text, or null if not found`;

/* ──────────── API ROUTES ──────────── */

/* Health check */
app.get('/api/health', (_req, res) => {
  const k = process.env.GEMINI_API_KEY;
  const hasKey = !!(k && k !== 'YOUR_GEMINI_API_KEY_HERE' && k.length >= 20);
  res.json({
    status: 'ok',
    version: '1.0.0',
    apiKeyConfigured: hasKey,
    uptime: process.uptime()
  });
});

/* Main analysis endpoint */
app.post('/api/analyse', apiLimiter, async (req, res) => {
  try {
    const { text, apiKey: clientKey } = req.body;

    if (!text || typeof text !== 'string' || text.trim().length < 50) {
      return res.status(400).json({
        error: 'Agreement text is too short or missing. Please provide the full rental agreement.'
      });
    }

    /* Use server env key first, fall back to client-provided key */
    let apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY_HERE' || apiKey.length < 20) {
      apiKey = clientKey;
    }

    if (!apiKey) {
      return res.status(400).json({
        error: 'No API key available. Please enter your Gemini API key.',
        needsKey: true
      });
    }

    /* Call Gemini API with retry for rate limits */
    /* Try gemini-2.0-flash-lite first (higher free quota), fall back to gemini-2.0-flash */
    let modelName = 'gemini-2.0-flash-lite';
    const geminiUrlFn = (m) => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;

    const geminiBody = {
      contents: [{
        parts: [{
          text: SYSTEM_PROMPT + '\n\nHere is the rental agreement to analyse:\n\n' + text.trim()
        }]
      }],
      generationConfig: {
        temperature: 0.2,
        topP: 0.8,
        maxOutputTokens: 8192
      }
    };

    /* Retry logic: up to 3 attempts with backoff for 429s, model fallback for 404s */
    let geminiRes;
    const models = ['gemini-2.5-flash', 'gemini-flash-latest'];
    let modelIdx = 0;
    const MAX_RETRIES = 3;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      geminiRes = await fetch(geminiUrlFn(models[modelIdx]), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(geminiBody)
      });

      /* If model not found, try next model */
      if (geminiRes.status === 404 && modelIdx < models.length - 1) {
        console.log(`Model ${models[modelIdx]} not found, trying ${models[modelIdx + 1]}...`);
        modelIdx++;
        continue;
      }

      if (geminiRes.status === 429 && attempt < MAX_RETRIES) {
        /* If rate limited, try the other model first */
        if (modelIdx < models.length - 1) {
          console.log(`Rate limited on ${models[modelIdx]}, trying ${models[modelIdx + 1]}...`);
          modelIdx++;
          continue;
        }
        const waitSec = attempt * 15;
        console.log(`Rate limited (429). Retry ${attempt}/${MAX_RETRIES} in ${waitSec}s...`);
        modelIdx = 0;   // reset to first model
        await new Promise(r => setTimeout(r, waitSec * 1000));
        continue;
      }
      break;
    }
    console.log(`Used model: ${models[modelIdx]}`);

    if (!geminiRes.ok) {
      const errBody = await geminiRes.text();
      console.error('Gemini API error:', geminiRes.status, errBody);

      let parsedErr = '';
      try { parsedErr = JSON.parse(errBody)?.error?.message || ''; } catch {}

      if (geminiRes.status === 400 || geminiRes.status === 403) {
        return res.status(401).json({
          error: 'Invalid API key. Please check your Gemini API key.' + (parsedErr ? ' (' + parsedErr + ')' : ''),
          needsKey: true
        });
      }
      if (geminiRes.status === 429) {
        return res.status(429).json({
          error: 'API rate limit exceeded. Free tier quota reached — please wait 1–2 minutes and try again.' + (parsedErr ? ' (' + parsedErr + ')' : '')
        });
      }
      return res.status(502).json({
        error: 'Gemini API error (HTTP ' + geminiRes.status + '). ' + (parsedErr || 'Please try again shortly.')
      });
    }

    const geminiData = await geminiRes.json();

    if (!geminiData.candidates?.[0]?.content?.parts?.[0]?.text) {
      return res.status(502).json({ error: 'Empty response from Gemini. Try again.' });
    }

    const rawText = geminiData.candidates[0].content.parts[0].text;

    /* Try to parse JSON from the response */
    let parsed;
    try {
      let jsonStr = rawText.trim().replace(/^```json?\s*/i, '').replace(/\s*```$/i, '');
      const match = jsonStr.match(/\{[\s\S]*\}/);
      if (match) jsonStr = match[0];
      parsed = JSON.parse(jsonStr);
    } catch (parseErr) {
      /* If JSON parsing fails, return raw text so frontend can display it */
      return res.json({ raw: rawText, parseError: true });
    }

    return res.json({ data: parsed });

  } catch (err) {
    console.error('Server error in /api/analyse:', err);
    return res.status(500).json({ error: 'Internal server error. Please try again.' });
  }
});

/* ──────────── TRANSLATE ENDPOINT ──────────── */
app.post('/api/translate', async (req, res) => {
  try {
    const { texts, targetLang, userKey } = req.body;
    if (!texts || !Array.isArray(texts) || !targetLang) {
      return res.status(400).json({ error: 'Missing texts or targetLang' });
    }

    const apiKey = userKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(401).json({ error: 'API Key missing' });
    }

    const models = ['gemini-2.5-flash', 'gemini-flash-latest'];
    let geminiRes;
    let modelIdx = 0;
    const MAX_RETRIES = 3;

    const promptText = `Translate the following JSON array of strings into ${targetLang}. Preserve the array structure exactly and return ONLY a valid JSON array of strings.\n\n${JSON.stringify(texts)}`;

    const geminiBody = {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: { responseMimeType: "application/json" }
    };

    const geminiUrlFn = (m) => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      geminiRes = await fetch(geminiUrlFn(models[modelIdx]), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(geminiBody)
      });

      if (geminiRes.status === 404 && modelIdx < models.length - 1) {
        modelIdx++;
        continue;
      }
      if (geminiRes.status === 429 && attempt < MAX_RETRIES) {
        if (modelIdx < models.length - 1) {
          modelIdx++;
          continue;
        }
        const waitSec = attempt * 5;
        modelIdx = 0;
        await new Promise(r => setTimeout(r, waitSec * 1000));
        continue;
      }
      break;
    }

    if (!geminiRes.ok) {
      return res.status(502).json({ error: 'Translation API error' });
    }

    const geminiData = await geminiRes.json();
    const rawText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!rawText) {
      return res.status(502).json({ error: 'Empty translation response' });
    }

    let parsed = JSON.parse(rawText.trim().replace(/^```json?\s*/i, '').replace(/\s*```$/i, ''));
    return res.json({ translatedTexts: parsed });

  } catch (err) {
    console.error('Translation error:', err);
    return res.status(500).json({ error: 'Translation failed' });
  }
});

/* Catch-all: serve index.html for SPA */
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

/* ──────────── ERROR HANDLER ──────────── */
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: 'File upload error: ' + err.message });
  }
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

/* ──────────── START SERVER ──────────── */
app.listen(PORT, () => {
  console.log(`
  ╔═══════════════════════════════════════════════════════╗
  ║                                                       ║
  ║   🏠  LeaseReader is running!                         ║
  ║                                                       ║
  ║   → Local:   http://localhost:${PORT}                    ║
  ║   → Network: http://0.0.0.0:${PORT}                     ║
  ║                                                       ║
  ║   API Key:   ✅ Configured                                ║
  ║                                                       ║
  ╚═══════════════════════════════════════════════════════╝
  `);
});
