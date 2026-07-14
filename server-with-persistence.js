const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const EVENTS_FILE = path.join(__dirname, 'events.json');

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Load events from file on startup
let events = [];
let eventIdCounter = 0;

if (fs.existsSync(EVENTS_FILE)) {
    try {
        const data = fs.readFileSync(EVENTS_FILE, 'utf8');
        const saved = JSON.parse(data);
        events = saved.events || [];
        eventIdCounter = saved.lastId || 0;
        console.log(`📂 Loaded ${events.length} events from file`);
    } catch (error) {
        console.error('Error loading events:', error);
    }
}

// Save events to file
function saveEvents() {
    fs.writeFileSync(EVENTS_FILE, JSON.stringify({
        events: events,
        lastId: eventIdCounter
    }, null, 2));
}

// 📨 Webhook endpoint
app.post('/webhook/event', (req, res) => {
    try {
        const event = {
            id: ++eventIdCounter,
            received_at: new Date().toISOString(),
            source_ip: req.ip || req.connection.remoteAddress,
            data: req.body
        };

        events.push(event);
        saveEvents();

        console.log(`📨 Event #${event.id} received`);
        res.json({ success: true, message: 'Event received successfully', eventId: event.id });

    } catch (error) {
        console.error('❌ Error processing event:', error);
        res.status(400).json({ success: false, error: error.message });
    }
});

// 📋 Get all events
app.get('/webhook/events', (req, res) => {
    res.json({ count: events.length, events: events });
});

// 📨 Graylog HTTP Notification endpoint
// Point Graylog's "HTTP Notification" URL field at: http://<host>:3000/webhook/graylog
app.post('/webhook/graylog', (req, res) => {
    try {
        const payload = req.body;
        const ev = payload.event || {};

        const event = {
            id: ++eventIdCounter,
            received_at: new Date().toISOString(),
            source_ip: req.ip || req.connection.remoteAddress,
            source: 'graylog',
            summary: {
                title: payload.event_definition_title,
                description: payload.event_definition_description,
                message: ev.message,
                priority: ev.priority,
                timestamp: ev.timestamp,
                streams: ev.streams,
                fields: ev.fields
            },
            raw: payload
        };

        events.push(event);
        saveEvents();

        console.log(`📨 Graylog alert #${event.id}: "${event.summary.title}" — ${event.summary.message}`);

        res.json({ success: true, message: 'Graylog notification received', eventId: event.id });

    } catch (error) {
        console.error('❌ Error processing Graylog notification:', error);
        res.status(400).json({ success: false, error: error.message });
    }
});

// 🔍 Get specific event by ID
app.get('/webhook/events/:id', (req, res) => {
    const eventId = parseInt(req.params.id);
    const event = events.find(e => e.id === eventId);
    if (!event) {
        return res.status(404).json({ success: false, error: 'Event not found' });
    }
    res.json(event);
});

// 🗑️ Clear all events
app.delete('/webhook/events', (req, res) => {
    events = [];
    saveEvents();
    res.json({ success: true, message: 'All events cleared' });
});

// 📊 Get stats
app.get('/webhook/stats', (req, res) => {
    const severityCounts = {};
    events.forEach(event => {
        const severity = (event.data && event.data.severity) || 'unknown';
        severityCounts[severity] = (severityCounts[severity] || 0) + 1;
    });
    res.json({
        total_events: events.length,
        severity_breakdown: severityCounts,
        latest_event: events[events.length - 1] || null
    });
});

// 🩺 Health check
app.get('/health', (req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString(), events_stored: events.length });
});

app.get('/', (req, res) => {
    res.json({
        service: 'SIEM Webhook Receiver (Persistent)',
        version: '1.0.0',
        endpoints: {
            'POST /webhook/event': 'Send event',
            'GET /webhook/events': 'Get all events',
            'GET /webhook/events/:id': 'Get event by ID',
            'DELETE /webhook/events': 'Clear all events',
            'GET /webhook/stats': 'Get statistics',
            'GET /health': 'Health check'
        }
    });
});

app.listen(PORT, () => {
    console.log(`🚀 Webhook receiver (persistent) running on http://localhost:${PORT}`);
    console.log(`💾 Events stored in: ${EVENTS_FILE}`);
});
