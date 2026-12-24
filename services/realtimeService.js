/**
 * Real-Time Server-Sent Events (SSE) Service (Assignment 1 Requirement)
 * Provides unidirectional, lightweight, persistent HTTP streaming for:
 * - Live order status notifications
 * - Inventory & stock availability alerts
 * - New customer reviews & AI reply approvals
 *
 * Technical Justification (over WebSockets):
 * - Works over standard HTTP/1.1 and HTTP/2 without custom WS handshakes
 * - Native browser reconnection handling via EventSource and `retry:` directive
 * - Supports `Last-Event-ID` out of the box for event replay after network dropouts
 * - Lower memory & server overhead for unidirectional server-to-client push
 */

const activeClients = new Map();
const eventHistory = []; // Circular buffer for event replay on reconnection
const MAX_HISTORY = 100;
let eventCounter = 0;

/**
 * Handle new SSE client connection
 */
const handleSseConnection = (req, res) => {
  // Set required SSE HTTP headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no' // Disable proxy buffering (e.g. NGINX)
  });

  const clientId = `client_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const userId = req.user._id.toString();

  activeClients.set(clientId, { res, userId, connectedAt: new Date() });

  // 1. Send connection acknowledgment with automatic reconnect interval (5000ms)
  res.write(`retry: 5000\n`);
  res.write(`event: connected\n`);
  res.write(`data: ${JSON.stringify({ clientId, status: 'connected', timestamp: new Date() })}\n\n`);

  // 2. Handle Reconnection: replay events missed since Last-Event-ID
  const lastEventId = req.headers['last-event-id'];
  if (lastEventId) {
    const lastId = Number.parseInt(lastEventId, 10);
    const missed = Number.isFinite(lastId)
      ? eventHistory.filter(e => e.id > lastId && (!e.targetUserId || e.targetUserId === userId))
      : [];
    missed.forEach(e => {
      res.write(`id: ${e.id}\n`);
      res.write(`event: ${e.eventType}\n`);
      res.write(`data: ${JSON.stringify(e.data)}\n\n`);
    });
  }

  // 3. Heartbeat keep-alive ping every 25 seconds to prevent intermediate proxy timeouts
  const heartbeat = setInterval(() => {
    res.write(`: heartbeat ping ${Date.now()}\n\n`);
  }, 25000);

  // 4. Clean up when client disconnects
  res.on('close', () => {
    clearInterval(heartbeat);
    activeClients.delete(clientId);
  });
};

/**
 * Broadcast an event to all connected clients
 */
const broadcastRealtimeEvent = (eventType, data, targetUserId = null) => {
  eventCounter++;
  const eventRecord = {
    id: eventCounter,
    eventType,
    data,
    targetUserId: targetUserId ? targetUserId.toString() : null,
    timestamp: new Date()
  };

  // Add to circular history buffer
  eventHistory.push(eventRecord);
  if (eventHistory.length > MAX_HISTORY) {
    eventHistory.shift();
  }

  const payload = `id: ${eventCounter}\nevent: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;

  for (const [clientId, client] of activeClients.entries()) {
    // If targetUserId is specified, only send to that user
    if (eventRecord.targetUserId && client.userId !== eventRecord.targetUserId) {
      continue;
    }

    try {
      client.res.write(payload);
    } catch (err) {
      activeClients.delete(clientId);
    }
  }
};

/**
 * Get active connection statistics
 */
const getRealtimeStats = () => ({
  activeClientsCount: activeClients.size,
  totalEventsEmitted: eventCounter,
  historyBufferSize: eventHistory.length
});

module.exports = {
  handleSseConnection,
  broadcastRealtimeEvent,
  getRealtimeStats
};
