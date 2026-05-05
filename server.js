require('dotenv').config();

const path = require('path');
const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;

const app = express();
const port = process.env.PORT || 3000;

// Google OAuth credentials - Set these in environment variables
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'YOUR_GOOGLE_CLIENT_ID';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || 'YOUR_GOOGLE_CLIENT_SECRET';
const CALLBACK_URL = process.env.CALLBACK_URL || 'http://localhost:3000/auth/google/callback';

// Middleware
app.use(cookieParser());
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 1000 * 60 * 60 * 24 }
}));
app.use(passport.initialize());
app.use(passport.session());

// Passport configuration
passport.use(new GoogleStrategy({
  clientID: GOOGLE_CLIENT_ID,
  clientSecret: GOOGLE_CLIENT_SECRET,
  callbackURL: CALLBACK_URL
}, (accessToken, refreshToken, profile, done) => {
  const user = {
    id: profile.id,
    displayName: profile.displayName,
    email: profile.emails[0].value,
    photo: profile.photos[0].value
  };
  return done(null, user);
}));

passport.serializeUser((user, done) => {
  done(null, user);
});

passport.deserializeUser((user, done) => {
  done(null, user);
});

// Authentication middleware
function ensureAuthenticated(req, res, next) {
  if (req.isAuthenticated()) {
    return next();
  }
  res.redirect('/');
}

// Root route - show login page (MUST be before static files)
app.get('/', (req, res) => {
  if (req.isAuthenticated()) {
    res.redirect('/chat');
  } else {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
  }
});

// Google OAuth routes
app.get('/auth/google',
  passport.authenticate('google', { scope: ['profile', 'email'] })
);

app.get('/auth/google/callback',
  passport.authenticate('google', { failureRedirect: '/' }),
  (req, res) => {
    res.redirect('/chat');
  }
);

// Chat page - protected route
app.get('/chat', ensureAuthenticated, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Logout route
app.get('/logout', (req, res) => {
  req.logout((err) => {
    if (err) {
      return res.status(500).send('Error logging out');
    }
    res.redirect('/');
  });
});

// Guest chat access
app.get('/guest', (req, res, next) => {
  const guestUser = { id: 'guest', displayName: 'Guest', email: null, photo: null };
  req.logIn(guestUser, (err) => {
    if (err) {
      return next(err);
    }
    res.redirect('/chat');
  });
});

// API endpoint to get current user
app.get('/api/user', (req, res) => {
  if (req.isAuthenticated()) {
    res.json({
      displayName: req.user.displayName,
      email: req.user.email,
      photo: req.user.photo,
      id: req.user.id
    });
  } else {
    res.status(401).json({ message: 'Not authenticated' });
  }
});

// Serve other static files after routes
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const assistantName = 'chat.io';

// Store authenticated users
const authenticatedUsers = new Map();

// Handle WebSocket upgrade with user authentication
server.on('upgrade', (req, socket, head) => {
  // This allows us to check authentication during upgrade
  if (req.user) {
    authenticatedUsers.set(socket, req.user);
  }
});

function broadcast(data) {
  const message = JSON.stringify(data);
  wss.clients.forEach((client) => {
    if (client.readyState === client.OPEN) {
      client.send(message);
    }
  });
}

function solveLinearEquation(left, right) {
  // Solve ax + b = c style equations, where left/right are strings.
  const expr = `${left}-(${right})`;
  const match = expr.match(/([+-]?\d*\.?\d*)x?([+-]\d+\.?\d*)?/);
  if (!match) {
    return null;
  }

  const a = parseFloat(match[1] === '' || match[1] === '+' ? '1' : match[1] === '-' ? '-1' : match[1]);
  const b = match[2] ? parseFloat(match[2]) : 0;
  if (Number.isNaN(a) || a === 0) {
    return null;
  }

  const x = -b / a;
  return `x = ${Number.isFinite(x) ? x : 'undefined'}`;
}

function solveQuadraticEquation(expr) {
  // Extract ax^2 + bx + c = 0 and solve using quadratic formula.
  const normalized = expr.replace(/\s+/g, '').replace(/\^2/g, 'x2').replace(/\*/g, '');
  const match = normalized.match(/([+-]?\d*\.?\d*)x2([+-]?\d*\.?\d*)x([+-]?\d+\.?\d*)=0/);
  if (!match) {
    return null;
  }

  const a = parseFloat(match[1] === '' || match[1] === '+' ? '1' : match[1] === '-' ? '-1' : match[1]);
  const b = parseFloat(match[2] === '' || match[2] === '+' ? '1' : match[2] === '-' ? '-1' : match[2]);
  const c = parseFloat(match[3]);
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) {
    return 'This equation has no real solutions.';
  }

  const sqrtD = Math.sqrt(discriminant);
  const x1 = (-b + sqrtD) / (2 * a);
  const x2 = (-b - sqrtD) / (2 * a);
  return `x = ${x1} or x = ${x2}`;
}

function normalizeMathText(text) {
  return text
    .replace(/(\d+)\s*(?:times|time|multiplied by|multiply by|multiply)\s*(\d+)/gi, '$1*$2')
    .replace(/(\d+)\s*[x×]\s*(\d+)/gi, '$1*$2')
    .replace(/(\d+)\s*(?:divided by|divide by|divide|over)\s*(\d+)/gi, '$1/$2')
    .replace(/\bplus\b/gi, '+')
    .replace(/\bminus\b/gi, '-')
    .replace(/\bsquared\b/gi, '^2')
    .replace(/\b(square root of|sqrt of|square root)\b/gi, 'sqrt')
    .replace(/\b(?:power of|to the power of|raised to the power of)\b/gi, '**')
    .replace(/\bthe\b/gi, '')
    .replace(/[^0-9A-Za-z.+\-*/^()% ]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function evaluateMathExpression(expr) {
  const safe = expr
    .replace(/\^/g, '**')
    .replace(/sqrt\(/gi, 'Math.sqrt(')
    .replace(/\s+/g, '');

  try {
    // eslint-disable-next-line no-eval
    const result = eval(safe);
    if (result !== undefined && Number.isFinite(result)) {
      return result;
    }
  } catch (error) {
    return null;
  }

  return null;
}

function extractMathExpression(text) {
  const normalized = normalizeMathText(text);
  const match = normalized.match(/(-?\d+(?:\.\d+)?(?:\s*(?:\*\*|[+\-*/^%])\s*-?\d+(?:\.\d+)?)+)/)
    || normalized.match(/sqrt\(\s*-?\d+(?:\.\d+)?\s*\)/i);
  return match ? match[1] : null;
}

function explainLinearEquation(left, right) {
  const cleaned = left.replace(/\s+/g, '');
  const aMatch = cleaned.match(/([+-]?\d*\.?\d*)x/);
  const bMatch = cleaned.match(/([+-]\d+\.?\d*)$/);
  const a = aMatch ? parseFloat(aMatch[1] === '' || aMatch[1] === '+' ? '1' : aMatch[1] === '-' ? '-1' : aMatch[1]) : 1;
  const b = bMatch ? parseFloat(bMatch[1]) : 0;
  if (Number.isNaN(a) || a === 0) return '';
  return `I moved the constant term to the other side and then divided by ${a}, which gives x = ${-b / a}.`;
}

function numberToWords(num) {
  const ones = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
  const tens = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
  if (num < 0) return `minus ${numberToWords(-num)}`;
  if (num < 20) return ones[num];
  if (num < 100) return tens[Math.floor(num / 10)] + (num % 10 === 0 ? '' : `-${ones[num % 10]}`);
  if (num < 1000) {
    const hundreds = Math.floor(num / 100);
    const remainder = num % 100;
    return `${ones[hundreds]} hundred${remainder === 0 ? '' : ` ${numberToWords(remainder)}`}`;
  }
  if (num < 1000000) {
    const thousands = Math.floor(num / 1000);
    const remainder = num % 1000;
    return `${numberToWords(thousands)} thousand${remainder === 0 ? '' : ` ${numberToWords(remainder)}`}`;
  }
  return num.toString();
}

function spellText(text) {
  const cleaned = text.trim().replace(/[^a-z0-9 ]/gi, '');
  return cleaned.split(/\s+/).map(word => word.split('').join('-')).join('   ');
}

function generateAiReply(text) {
  const lower = text.toLowerCase().trim();
  if (lower.includes('spell') || lower.includes('spelling')) {
    const target = lower
      .replace(/^(?:please\s+)?(?:how(?:\s+do(?:\s+you|\s+i)?|\s+to|\s+would\s+you)?\s+spell|what is the spelling of|spell the number|spell the word for|spell)\s*/i, '')
      .replace(/[?\.]*$/, '')
      .trim();

    const digitMatch = (target.match(/^(\d+)$/) || target.match(/\b(\d+)\b/));
    if (digitMatch) {
      const number = parseInt(digitMatch[1], 10);
      return `The number ${number} is spelled "${numberToWords(number)}".`;
    }

    if (target) {
      return `The spelling is: ${spellText(target)}.`;
    }

    const fallbackDigits = lower.match(/\b(\d+)\b/);
    if (fallbackDigits) {
      const number = parseInt(fallbackDigits[1], 10);
      return `The number ${number} is spelled "${numberToWords(number)}".`;
    }

    return 'Please tell me the word or number you want me to spell.';
  }

  const question = lower.replace(/^(?:what is|what's|calculate|compute|evaluate)\s+/, '');
  const mathExpr = extractMathExpression(question) || extractMathExpression(lower);

  if (mathExpr) {
    const mathAnswer = evaluateMathExpression(mathExpr);
    if (mathAnswer !== null) {
      return `I think the answer is ${mathAnswer}. I can also explain how I solved it if you'd like.`;
    }
  }

  const normalized = normalizeMathText(lower);
  const equationMatch = normalized.match(/(?:solve\s+)?(.+?)\s*=\s*(.+)/);
  if (equationMatch) {
    const left = equationMatch[1];
    const right = equationMatch[2];

    if (left.includes('x2') || left.includes('x^2') || right.includes('x2') || right.includes('x^2')) {
      const response = solveQuadraticEquation(`${left}=${right}`);
      if (response) {
        return `${response} If you want, I can walk through the steps to solve that quadratic equation.`;
      }
    }

    const linear = solveLinearEquation(left, right);
    if (linear) {
      const explanation = explainLinearEquation(left, right);
      return `${linear} ${explanation}`.trim();
    }
  }

  const arithmeticMatch = normalized.match(/(-?\d+(?:\.\d+)?)(\s*[+\-*/]\s*)(-?\d+(?:\.\d+)?)/);
  if (arithmeticMatch) {
    try {
      const expr = arithmeticMatch[0].replace(/\s+/g, '');
      // eslint-disable-next-line no-eval
      const result = eval(expr);
      if (result !== undefined) {
        return `The answer is ${result}.`;      
      }
    } catch (error) {
      // continue to normal replies
    }
  }

  if (/\b(hello|hi|hey|good morning|good afternoon|good evening)\b/.test(lower)) {
    return 'Hi there! I am Chat.Io AI, your friendly assistant. I can help with questions, math, and ideas. What would you like to talk about?';
  }

  if (/\b(how are you|how are you doing)\b/.test(lower)) {
    return 'I am doing great, thanks for asking! I am here to help you with questions, learning, or just chatting.';
  }

  if (/\b(what is your name|who are you)\b/.test(lower)) {
    return 'I am Chat.Io AI, a conversational assistant that can help answer questions, solve problems, and chat with you.';
  }

  if (/\b(can you|help me|what can you do|assist me|tell me)\b/.test(lower)) {
    return 'I can answer questions, help with math, explain ideas, suggest code, or chat about things you want to learn.';
  }

  if (/\b(what(?:'s| is)? the time|what time is it|current time|time\s+now)\b/.test(lower)) {
    return `The current time is ${new Date().toLocaleTimeString()}.`;
  }

  if (lower.includes('date') || lower.includes('today')) {
    return `Today is ${new Date().toLocaleDateString()}.`;
  }

  if (/\b(javascript|node|html|css)\b/.test(lower)) {
    return 'I can help explain web development concepts, review code, or suggest improvements for your app.';
  }

  if (/\b(code|program|build)\b/.test(lower)) {
    return 'Ask me about a feature you want to build, and I can help with the logic or sample code.';
  }

  if (/\bweather\b/.test(lower)) {
    return 'I cannot fetch live weather here, but I can tell you how to build a weather app or check the forecast online.';
  }

  if (/\b(thanks|thank you)\b/.test(lower)) {
    return 'You are welcome! I am happy to help whenever you want to chat.';
  }

  if (/\b(bye|goodbye)\b/.test(lower)) {
    return 'Goodbye! Come back anytime if you want to chat again.';
  }

  if (/\b(what|why|how|who|where|when)\b/.test(lower)) {
    return 'That is a good question. I can help explain the idea or walk through an answer step by step.';
  }

  const responses = [
    'That sounds interesting. Tell me more so I can help you better.',
    'I am still learning, but I can try to answer your question or explain the idea.',
    'I can help with examples, step-by-step thinking, or code suggestions if you want.',
    'I may not be perfect, but I can still help you learn and build your app.'
  ];
  return responses[Math.floor(Math.random() * responses.length)];
}

wss.on('connection', (ws, req) => {
  console.log('Client connected');

  ws.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      return;
    }

    if (data.type === 'join') {
      ws.username = data.user || 'Anonymous';
      ws.userEmail = data.email || null;
      ws.userPhoto = data.photo || null;
      broadcast({
        type: 'notice',
        text: `${ws.username} joined the chat`,
        time: new Date().toLocaleTimeString()
      });
      return;
    }

    if (data.type === 'message') {
      if (!ws.username) {
        ws.username = data.user || 'Anonymous';
      }

      broadcast({
        type: 'message',
        user: ws.username,
        text: data.text,
        email: ws.userEmail,
        photo: ws.userPhoto,
        time: new Date().toLocaleTimeString()
      });

      const reply = generateAiReply(data.text);
      setTimeout(() => {
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify({
            type: 'assistant',
            user: assistantName,
            text: reply,
            time: new Date().toLocaleTimeString()
          }));
        }
      }, 900);
    }
  });

  ws.on('close', () => {
    if (ws.username) {
      broadcast({
        type: 'notice',
        text: `${ws.username} left the chat`,
        time: new Date().toLocaleTimeString()
      });
    }
    console.log('Client disconnected');
  });
});

server.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
