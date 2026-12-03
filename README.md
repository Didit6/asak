# Axak — Puter.js AI Chat

A static AI chat interface built for GitHub Pages. No backend or developer API key is required; users sign in with their own Puter account.

## Features
- Puter.js AI chat and model selector
- Puter account sign-in
- Local chat history (browser localStorage)
- New chat, delete chat, clear current chat
- Markdown rendering with sanitization
- Copy assistant responses
- Responsive mobile and desktop layout

## Deploy to GitHub Pages
1. Push the contents of this folder to the root of `Rdmw73/axak` on the `main` branch.
2. Open **Settings → Pages** in the repository.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select branch `main` and folder `/ (root)`, then Save.
5. Wait for the Pages deployment. The expected URL is `https://rdmw73.github.io/axak/`.

## Local preview
Open `index.html` in a browser or run a static server:

```sh
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

## Notes
- AI access and usage are provided by Puter and governed by the signed-in user's Puter account and current Puter policies.
- Chat history is stored only in the current browser's localStorage. Clearing browser data removes it.
- This is a client-side static app. Do not put private API keys or secrets in its files.
# asak
# asak
