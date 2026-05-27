# SentiFloodResQ Frontend

React + Vite frontend for SentiFloodResQ. Deploy this repository to Vercel.

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set these values in `.env.local`:

```env
VITE_API_BASE_URL=http://127.0.0.1:8002
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_browser_key
```

## Vercel

Build command:

```text
npm run build
```

Output directory:

```text
dist
```

Environment variables:

```env
VITE_API_BASE_URL=https://your-backend-api-domain.com
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_browser_key
```
