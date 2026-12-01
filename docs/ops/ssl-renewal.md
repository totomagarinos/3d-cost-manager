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

Edit `/etc/letsencrypt/renewal/3dcostmanager.com.conf` and add:

```ini
pre_hook = cd /ruta/al/proyecto && docker compose stop web
post_hook = cd /ruta/al/proyecto && docker compose start web
```

Then confirm the timer exists:

```bash
systemctl list-timers | grep -i certbot
sudo systemctl enable --now certbot.timer    # if missing
```

Test the full cycle (this briefly takes the site down):

```bash
sudo certbot renew --dry-run
```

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
