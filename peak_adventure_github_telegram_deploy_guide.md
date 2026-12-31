# GitHub & Telegram Mini App Deployment Guide

## 1. Export Project from Stitch
1. Press **Cmd/Ctrl + Shift + E** (or click **Export → ZIP** in the canvas toolbar).
2. Extract the downloaded ZIP folder on your computer.

## 2. Push to GitHub
```bash
cd peak-adventure
git init
git add .
git commit -m "Initial commit: Peak Adventure Anime RPG"
git branch -M main
git remote add origin https://github.com/<your-username>/peak-adventure.git
git push -u origin main
```

## 3. Host for Telegram Mini App (GitHub Pages / Vercel)
- **GitHub Pages**: Go to **Repository Settings → Pages**, set Source to `main` branch (`/root`), and save.
- Your live entry URL will be:
  `https://<your-username>.github.io/peak-adventure/screens/peak-adventure-hud/PeakAdventureGame.html`

## 4. Connect to Telegram Bot (`@BotFather`)
1. Open `@BotFather` in Telegram and run `/newapp` (or `/setmenubutton` on your existing bot).
2. Paste the hosted HTTPS URL above as the **Web App URL**.
3. Test in both **Bot DM** and **Group Chat** (`@your_bot_name`).
4. For real **Telegram Stars** payments, connect `Telegram.WebApp.openInvoice(invoiceUrl)` to your bot backend's `createInvoiceLink` (`currency: "XTR"`).
