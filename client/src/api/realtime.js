const listeners = new Set();
let eventSource;

const startEventSource = () => {
  if (eventSource || typeof window === 'undefined' || typeof window.EventSource !== 'function') return;

  eventSource = new window.EventSource('/api/realtime/stream', { withCredentials: true });
  ['review.created', 'reviews.synced', 'notification.created'].forEach((eventType) => {
    eventSource.addEventListener(eventType, (event) => {
      let data;
      try {
        data = JSON.parse(event.data);
      } catch (error) {
        console.error(`Invalid ${eventType} event received over SSE.`, error);
        return;
      }
      listeners.forEach(listener => listener(eventType, data));
    });
  });
};

export const subscribeToRealtime = (listener) => {
  listeners.add(listener);
  startEventSource();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && eventSource) {
      eventSource.close();
      eventSource = undefined;
    }
  };
};
