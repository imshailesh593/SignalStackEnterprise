# Deploying SignalStack to `signalstack.mavericinfotech.in` (`82.112.239.4`)

## 1. DNS Prerequisite
Ensure the `A` record is active and propagating:
- Host: `signalstack` (or `signalstack.mavericinfotech.in`)
- Type: `A`
- Value: `82.112.239.4`

Open firewall ports `80/tcp` and `443/tcp` on `82.112.239.4` so Caddy can issue automatic Let's Encrypt TLS certificates.

## 2. Server Setup (Ubuntu/Debian on `82.112.239.4`)
```bash
git clone https://github.com/imshailesh593/SignalStackEnterprise.git /opt/signalstack
cd /opt/signalstack
cp .env.example .env
```

Edit `.env` with production secrets:
- `JWT_SECRET` (64+ char random string)
- `TOKEN_ENCRYPTION_KEY` (64 hex chars: `openssl rand -hex 32`)
- `POSTGRES_PASSWORD` (strong password)
- `GOOGLE_REDIRECT_URI=https://signalstack.mavericinfotech.in/v1/oauth/google/callback`
- `RAZORPAY_WEBHOOK_SECRET` / `STRIPE_WEBHOOK_SECRET` (if live billing webhooks are enabled)

## 3. Launch Production Stack
```bash
docker compose -f docker-compose.prod.yml up -d --build
```

## 4. Verify Live Health
```bash
curl -s https://signalstack.mavericinfotech.in/health
```
Expected response includes `"ok": true`, `"webBuilt": true`, and `"domain": "signalstack.mavericinfotech.in"`.
