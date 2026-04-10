const express = require('express');
const helmet  = require('helmet');
const cors    = require('cors');

const routes       = require('./routes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.use(helmet());
app.use(cors());

// Stripe webhook path needs raw body BEFORE express.json() parses it.
// Route handler lives in routes/billing.js (mounted via routes/index.js).
// Ref: rules/security.md → Stripe Integration → Webhooks must verify Stripe-Signature header
app.use('/api/billing/webhook', express.raw({ type: 'application/json' }));

app.use(express.json());

app.use('/api', routes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use(errorHandler);

module.exports = app;
