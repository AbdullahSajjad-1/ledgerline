const client = require('@prometheus-io/client');

// CPU, memory and event loop metrics for the Node process
client.collectDefaultMetrics();

const duration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Time taken to answer HTTP requests, in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5]
});

// Times every request. The label is the route pattern (/:id), not the real URL,
// so Prometheus does not get a new series for every transaction.
exports.measureRequests = (req, res, next) => {
  const stop = duration.startTimer();

  res.on('finish', () => stop({
    method: req.method,
    route: req.route ? (req.baseUrl || '') + req.route.path : 'unmatched',
    status: res.statusCode
  }));
  next();
};

// Prometheus reads this page every few seconds
exports.showMetrics = async (req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
};
