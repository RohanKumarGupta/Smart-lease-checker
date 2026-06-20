# 🏠 LeaseReader

An AI-powered rental agreement analyser built specifically for tenants in India (with a focus on Bangalore/Karnataka laws). LeaseReader extracts the text from your uploaded PDF or pasted agreement, runs it through Google's powerful Gemini 2.5 Flash AI to identify red flags, missing clauses, and risky terms, and provides a clear 1-100 risk score.

## ✨ Features
* **Zero Database & 100% Private**: All documents and history are processed securely in memory and stored purely locally in the user's browser `localStorage`. No data is saved to any database.
* **Smart PDF Parsing**: Extracts text purely client-side using `pdf.js`.
* **AI Analysis via Gemini**: Uses `gemini-2.5-flash` for blazing-fast legal analysis with automatic exponential backoff and retry logic built into the backend.
* **Voice Walkthrough**: A fully-featured accessibility tool that reads the analysis aloud using the browser's native Web Speech API.
* **Real-time Translation**: Translates the AI's analysis into Hindi or Kannada on the fly using a dedicated backend translation endpoint before triggering the voice walkthrough.
* **Premium Glassmorphism Design**: Fluid 3D UI, responsive layouts, and smooth micro-animations written in Vanilla CSS.

## 🛠️ Tech Stack
* **Frontend**: HTML5, Vanilla CSS3, Vanilla JavaScript (No frameworks, No React/Vue/Angular).
* **Backend Proxy**: Node.js, Express (used purely to protect the Gemini API key and handle rate limits/translations).
* **AI Model**: Google Gemini 2.5 Flash via REST API.

## 📂 Project Structure
```
d:\bang\
├── .env                  # Environment variables (Add your API key here)
├── server.js             # Node.js backend proxy handling Gemini API & Translations
├── package.json          # Node dependencies
└── public/               # Frontend assets served by Express
    ├── index.html        # Main SPA HTML structure
    ├── css/
    │   └── styles.css    # Premium Glassmorphism UI styling
    └── js/
        └── app.js        # Core frontend logic (PDF parsing, UI state, Voice Walkthrough)
```

## 🚀 Getting Started for Developers

### Prerequisites
1. **Node.js**: Make sure you have Node.js (v18+) installed.
2. **Google Gemini API Key**: Get a free API key from [Google AI Studio](https://aistudio.google.com/).

### Installation
1. Clone the repository and navigate into the project directory.
2. Install the lightweight Node dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file in the root directory and add your Google Gemini API key:
   ```env
   GEMINI_API_KEY=your_google_gemini_api_key_here
   PORT=3000
   ```

### Running the App
Start the local server:
```bash
node server.js
```
*The app will be live at `http://localhost:3000`*

## 🧑‍💻 Architecture Notes
* **Why the Node Server?**: The initial version of LeaseReader ran the Gemini API call directly from the browser. However, this exposed the API key to the client. The current `server.js` acts as a secure, lightweight proxy that hides the key, manages free-tier `429 Quota Exceeded` errors with intelligent backoff logic, and dynamically routes to alternative models.
* **Voice Walkthrough Translation**: The Web Speech API cannot natively translate text. If a user selects Hindi or Kannada, `app.js` issues a request to `/api/translate`. The backend passes the English script to Gemini for a rapid JSON array translation, which is then sent back to the browser and seamlessly spoken aloud. 

## 📜 License
MIT License
