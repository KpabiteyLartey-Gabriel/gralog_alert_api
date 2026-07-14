# SIEM Webhook Receiver (Express.js)

A simple webhook receiver for SIEM events, built with Express.js.

## Setup

```bash
npm install
```

## Run

In-memory storage (resets on restart):
```bash
npm start
```

With file-based persistence (saves to `events.json`):
```bash
npm run start:persistent
```

Auto-reload during development (requires `devDependencies` installed):
```bash
npm run dev
```

The server runs on `http://localhost:3000` by default. Set the `PORT` environment variable to change it.

## Testing with Postman

1. Open Postman.
2. Click **Import** → select `postman/SIEM-Webhook.postman_collection.json` from this folder.
3. The collection uses a `baseUrl` variable set to `http://localhost:3000` — edit it in the collection's **Variables** tab if you run the server on a different port.
4. Start the server (`npm start`), then run requests in this order:
   - **Health Check** — confirms the server is up
   - **Send Event (High Severity)** / **Send Event (Medium Severity)** — POST sample alerts
   - **Get All Events** — see everything stored
   - **Get Event by ID** — fetch a single event (update the `1` in the URL to match a returned `eventId`)
   - **Get Stats** — severity breakdown
   - **Clear All Events** — wipe storage

## Endpoints

| Method | Path                  | Description            |
|--------|-----------------------|-------------------------|
| POST   | /webhook/event        | Receive a generic event |
| POST   | /webhook/graylog      | Receive a Graylog HTTP notification |
| GET    | /webhook/events       | List all events         |
| GET    | /webhook/events/:id   | Get a single event      |
| DELETE | /webhook/events       | Clear all events        |
| GET    | /webhook/stats        | Severity breakdown      |
| GET    | /health               | Health check            |
| GET    | /                     | API info                |

## Receiving Graylog Notifications

Graylog fires webhooks through its **HTTP Notification** type, configured under
**Alerts → Notifications → Create notification → HTTP notification**. Point its
URL field at:

```
http://<your-server>:3000/webhook/graylog
```

That route (separate from the generic `/webhook/event`) is built to match Graylog's
actual notification payload shape:

```json
{
  "event_definition_id": "...",
  "event_definition_type": "aggregation-v1",
  "event_definition_title": "High Severity Alerts",
  "event_definition_description": "...",
  "job_definition_id": "...",
  "job_trigger_id": "...",
  "event": {
    "id": "...",
    "timestamp": "2026-07-12T15:27:49.644Z",
    "streams": ["..."],
    "message": "event: count()=5 triggered condition [count() > 3]",
    "source": "graylog-node-01",
    "priority": 2,
    "fields": {}
  },
  "backlog": []
}
```

`server.js` extracts `event_definition_title`, `event.message`, `event.priority`,
`event.timestamp`, etc. into a `summary` field, and also stores the full original
payload under `raw` in case you need something not surfaced in the summary.

**Steps in Graylog:**
1. **Alerts → Notifications → Create notification**
2. Notification Type: **HTTP notification**
3. URL: `http://<your-server>:3000/webhook/graylog`
4. Method: `POST`, Content Type: `application/json` (both are the defaults)
5. Save, then attach this notification to an Event Definition (**Alerts → Event Definitions → your definition → Notifications**), or use **Execute Test Notification** to fire a one-off test.

**If Graylog can't reach your machine:** Graylog's server — not your browser — has to
be able to open a connection to that URL. If Graylog runs on another machine, in a
Docker container, or in the cloud, `http://localhost:3000` won't resolve from its side.
Options:
- Run this receiver on a host Graylog can already reach on your network, and use that host's IP/hostname instead of `localhost`.
- For quick local testing, tunnel it out with a tool like `ngrok http 3000` and use the `https://...ngrok...` URL Graylog gives you.
- If Graylog runs in Docker on the same machine as this server, use `http://host.docker.internal:3000/webhook/graylog` instead of `localhost`.

You can test the endpoint yourself first with the **Simulate Graylog Notification**
request in the Postman collection — it sends a realistic Graylog payload without
needing a real Graylog instance at all.

## Other SIEM Integration Examples

**Wazuh** (`ossec.conf`):
```xml
<integration>
  <name>custom-webhook</name>
  <hook_url>http://your-server:3000/webhook/event</hook_url>
  <level>10</level>
</integration>
```

## Notes

- `server.js` stores events in memory only — restarting the process clears them.
- `server-with-persistence.js` writes events to `events.json` in the project folder so they survive restarts.
- For real production use, swap the in-memory array / JSON file for a proper database (Postgres, MongoDB, etc.), and add authentication (e.g. a shared secret header) on the `/webhook/event` endpoint so it can't be spammed by anyone who finds the URL.
