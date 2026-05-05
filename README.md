# chat.io - Real-Time Chat with Google Login

A modern real-time messaging app using WebSockets with Google OAuth authentication.

## Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Set Up Google OAuth Credentials

To enable Google login, you'll need to:

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a new project (or use an existing one)
3. Enable the Google+ API
4. Go to "Credentials" → "Create Credentials" → "OAuth 2.0 Client ID"
5. Choose "Web application"
6. Add authorized redirect URIs:
   - `http://localhost:3000/auth/google/callback` (for local development)
   - Your production URL + `/auth/google/callback` (when deploying)
7. Copy your Client ID and Client Secret

### 3. Create Environment File

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env` with your Google OAuth credentials:
```
GOOGLE_CLIENT_ID=your_client_id_here
GOOGLE_CLIENT_SECRET=your_client_secret_here
CALLBACK_URL=http://localhost:3000/auth/google/callback
SESSION_SECRET=change_this_to_a_random_string
```

### 4. Start the Server

```bash
npm start
```

Open `http://localhost:3000` in your browser.

## Features

- **Google OAuth Login** - Secure authentication with Google accounts
- **Real-time Messaging** - WebSocket-powered instant messaging
- **Guest Access** - Optional chat without login
- **AI Assistant** - Ask questions, solve math problems, and chat naturally
- **Math Solver** - Solve equations and perform calculations

## How it Works

- `server.js` - Express server with Passport.js authentication and WebSocket handler
- `public/login.html` - Google login page
- `public/index.html` - Real-time chat interface
- `public/client.js` - WebSocket client connecting to the chat server

