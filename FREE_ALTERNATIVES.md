# Free AI Alternatives & Webhook Explanation

## Free AI Alternatives for Triage

### 1. **Ollama (Recommended - Completely Free)**
- Runs locally on your machine
- No API keys needed
- Works offline
- Supports multiple models (Llama, Mistral, etc.)

**Setup:**
```bash
# Install Ollama
# Download from: https://ollama.ai/

# Pull a model
ollama pull llama3.2

# Run model
ollama run llama3.2
```

**Integration:**
```typescript
// Use Ollama's local API
const response = await fetch('http://localhost:11434/api/generate', {
  method: 'POST',
  body: JSON.stringify({
    model: 'llama3.2',
    prompt: yourTriagePrompt,
    format: 'json'
  })
});
```

### 2. **Groq (Free API)**
- Fast inference
- Free tier available
- Requires API key but free to use

**Setup:**
```bash
# Get free API key from: https://groq.com/
```

**Integration:**
```typescript
// Similar to OpenAI format
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
```

### 3. **Hugging Face Inference API (Free Tier)**
- Free tier available
- Many models to choose from
- Rate limited but usable

**Setup:**
```bash
# Get free token from: https://huggingface.co/
```

### 4. **Rule-Based Fallback (No AI Needed)**
- Use heuristic detectors only
- Pattern matching for common issues
- No AI required
- Works perfectly for basic monitoring

**Implementation:**
```typescript
// Rule-based triage without AI
function ruleBasedTriage(detections: any[]) {
  const issues = [];
  
  detections.forEach(detection => {
    if (detection.type === 'blank_page') {
      issues.push({
        severity: 'P1',
        summary: 'Blank page detected',
        likely_cause: 'Server error or missing content'
      });
    }
    
    if (detection.type === 'slow_load' && detection.value > 10000) {
      issues.push({
        severity: 'P2',
        summary: 'Very slow page load',
        likely_cause: 'Performance issue or large assets'
      });
    }
    
    if (detection.type === 'console_error') {
      issues.push({
        severity: 'P2',
        summary: 'JavaScript errors detected',
        likely_cause: 'Code bug or missing dependency'
      });
    }
  });
  
  return issues;
}
```

## What is a Webhook URL?

### Slack Webhook URL Explained
A webhook URL is a special URL that allows applications to send messages to Slack automatically.

**How it works:**
1. You create a webhook in your Slack workspace
2. Slack gives you a unique URL like: `https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXX`
3. Your monitoring agent sends HTTP POST requests to this URL
4. Slack displays the messages in your chosen channel

**Is it required?**
- **NO** - It's completely optional
- The monitoring works perfectly without it
- You only need it if you want Slack notifications

### Free Alternatives to Slack Webhooks

**1. Discord Webhooks (Free)**
```typescript
// Similar to Slack, but for Discord
const discordWebhook = 'https://discord.com/api/webhooks/YOUR_WEBHOOK_URL';
```

**2. Email Alerts (Free)**
```typescript
// Use email services like SendGrid (free tier) or Gmail API
// Or simple SMTP if you have a mail server
```

**3. Local Notifications (Free)**
```typescript
// Desktop notifications
const notifier = require('node-notifier');
notifier.notify({
  title: 'Monitoring Alert',
  message: 'Issue detected on website'
});
```

**4. Console/Log Only (Free)**
```typescript
// Just log to console/file
console.log('ALERT: Issue detected');
fs.appendFileSync('alerts.log', alertMessage);
```

**5. Telegram Bot (Free)**
```typescript
// Use Telegram Bot API
const telegramToken = 'YOUR_BOT_TOKEN';
const chatId = 'YOUR_CHAT_ID';
```

## Recommended Setup for Free Usage

### Option 1: Ollama + Local Notifications (Completely Free)
```env
# .env configuration
BASE_URL=https://medjourne.com
AI_PROVIDER=ollama
OLLAMA_MODEL=llama3.2
OLLAMA_BASE_URL=http://localhost:11434
ALERT_METHOD=console
```

### Option 2: Rule-Based + Email (Free)
```env
# .env configuration
BASE_URL=https://medjourne.com
AI_PROVIDER=rule-based
ALERT_METHOD=email
SMTP_HOST=smtp.gmail.com
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

### Option 3: No AI, No Alerts (Minimal Setup)
```env
# .env configuration
BASE_URL=https://medjourne.com
AI_PROVIDER=none
ALERT_METHOD=none
```

## Cost Comparison

| Solution | Cost | Setup Difficulty | Features |
|----------|------|------------------|----------|
| NVIDIA NIM | Paid | Easy | High quality |
| Ollama | Free | Medium | Good quality, local |
| Groq | Free (tier) | Easy | Fast, good quality |
| Rule-based | Free | Easy | Basic, no AI |
| No AI | Free | Easy | Detectors only |

## My Recommendation

**For your case (no budget):**

1. **Start with rule-based triage** - No AI needed, works immediately
2. **Use console/file logging** - No webhooks needed
3. **Later add Ollama** - If you want AI analysis, it's completely free

This gives you a fully functional monitoring system at zero cost.
