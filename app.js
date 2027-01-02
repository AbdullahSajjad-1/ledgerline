const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const morgan = require('morgan');

const transactions = require('./routes/transactions');
const { getSystem } = require('./controllers/system');
const { measureRequests, showMetrics } = require('./metrics');

const app = express();

app.use(express.json());

if(process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Is the process up? Used by Docker, Kubernetes and the deploy script.
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Can it serve requests? Only when the database is connected (readyState 1).
app.get('/ready', (req, res) => {
  const ready = mongoose.connection.readyState === 1;

  res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'database not connected' });
});

// nginx does not pass /metrics on, so it is only reachable inside the network
app.get('/metrics', showMetrics);

// The Walkthrough page asks for this every few seconds
app.get('/api/v1/system', getSystem);

// Everything below is measured. The checks above are not, or they would hide real traffic.
app.use(measureRequests);

app.use('/api/v1/transactions', transactions);

if(process.env.NODE_ENV === 'production') {
  app.use(express.static('client/build'));

  app.get('*', (req, res) => res.sendFile(path.resolve(__dirname, 'client', 'build', 'index.html')));
}

module.exports = app;
