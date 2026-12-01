# SSL renewal runbook — 3dcostmanager.com

Let's Encrypt certificates last 90 days and must be renewed ~30 days before expiry.
Nginx runs inside the `web` container and reads the certificate **at startup**, so a
renewed file is not served until nginx reloads.

## Why the automatic renewal fails

The certificate is issued with the `standalone` authenticator, which binds port 80.
`docker-compose.yml` maps port 80 to the `web` container, so an unattended
`certbot renew` cannot bind it and fails silently.

Evidence: the 2026-12-01 renewal only succeeded after `docker compose stop web`, and
Telegram recorded `Connection refused` during that window.

## Diagnose

```bash
# What the host has on disk
sudo openssl x509 -enddate -noout -in /etc/letsencrypt/live/3dcostmanager.com/fullchain.pem

# What the internet is actually served
echo | openssl s_client -servername 3dcostmanager.com -connect 3dcostmanager.com:443 2>/dev/null \
  | openssl x509 -noout -dates

# Certbot's view
sudo certbot certificates
```

If the file date is newer than the served date, only the reload is missing.

## Renew manually

```bash
cd /ruta/al/proyecto
docker compose stop web
sudo certbot renew
docker compose start web
```

Starting the container reloads nginx, so no separate `nginx -s reload` is required.

Verify:

```bash
curl -s -o /dev/null -w '%{http_code} %{ssl_verify_result}\n' https://3dcostmanager.com/
```

Expected: `200 0`.

## Make it automatic

Use the hook directories instead of editing the renewal config. Certbot rewrites
`/etc/letsencrypt/renewal/3dcostmanager.com.conf` on its own, so a typo there breaks
renewal silently; the hook directories are the supported surface and require no edits
to the certificate configuration.

```bash
sudo mkdir -p /etc/letsencrypt/renewal-hooks/pre /etc/letsencrypt/renewal-hooks/post

sudo tee /etc/letsencrypt/renewal-hooks/pre/stop-web.sh >/dev/null <<'EOF'
#!/bin/sh
cd /ruta/al/proyecto && docker compose stop web
EOF

sudo tee /etc/letsencrypt/renewal-hooks/post/start-web.sh >/dev/null <<'EOF'
#!/bin/sh
cd /ruta/al/proyecto && docker compose start web
EOF

sudo chmod +x /etc/letsencrypt/renewal-hooks/pre/stop-web.sh
sudo chmod +x /etc/letsencrypt/renewal-hooks/post/start-web.sh
```

The `post` hook runs even when the renewal fails, so a failure never leaves the site
down. Restarting the container is what reloads nginx with the new certificate.

Then confirm the timer exists:

```bash
systemctl list-timers | grep -i certbot
sudo systemctl enable --now certbot.timer    # if missing
```

The timer is what actually triggers the renewal; without it the hooks never run.

Test the full cycle (this briefly takes the site down):

```bash
sudo certbot renew --dry-run
```

Expected output includes both hook lines and ends with
`Congratulations, all simulated renewals succeeded`.

`Hook 'pre-hook' ran with error output:` is cosmetic, not a failure. Certbot labels
any stderr output as "error output", and `docker compose stop/start` writes its
`Container ... Stopping` progress lines to stderr. The exit code is what matters, and
the run is healthy as long as the simulated renewal reports success.

The certificate covers both `3dcostmanager.com` and `www.3dcostmanager.com`; certbot
renews both names in one request.

## An expired certificate also breaks Telegram

Telegram refuses to deliver webhook updates to a host with an invalid certificate.
Symptom: `getWebhookInfo` reports `pending_update_count` growing and
`last_error_message: SSL error ... certificate verify failed`. Renewing and reloading
fixes it, and the queued updates are delivered.

## Incident log

- 2026-09-02 — certificate issued.
- 2026-12-01 13:44 UTC — expired after 90 days; the site served an invalid cert and
  the Telegram webhook stopped delivering (2 pending updates).
- 2026-12-01 20:43 UTC — renewed manually after stopping the `web` container.
  New expiry: 2027-03-01.
- 2026-12-01 22:10 UTC — pre/post hooks installed under
  `/etc/letsencrypt/renewal-hooks/` and verified with `certbot renew --dry-run`.
  `certbot.timer` confirmed active (last run 06:14 UTC, next 22:36 UTC), so the
  renewal is now unattended. Next real renewal is due around 2027-01-30, when the
  certificate enters its 30-day window.
