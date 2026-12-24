const { EventEmitter } = require('events');
const {
  handleSseConnection,
  broadcastRealtimeEvent
} = require('../../services/realtimeService');

describe('Realtime SSE service', () => {
  test('review events are delivered only to the matching authenticated user', () => {
    const request = new EventEmitter();
    request.user = { _id: { toString: () => 'user-a' } };
    request.headers = {};

    const response = new EventEmitter();
    const writes = [];
    response.writeHead = jest.fn();
    response.write = (chunk) => writes.push(chunk);

    handleSseConnection(request, response);
    broadcastRealtimeEvent('review.created', { reviewId: 'private-review' }, 'user-b');
    expect(writes.join('')).not.toContain('private-review');

    broadcastRealtimeEvent('review.created', { reviewId: 'owned-review' }, 'user-a');
    expect(writes.join('')).toContain('owned-review');

    response.emit('close');
  });
});
