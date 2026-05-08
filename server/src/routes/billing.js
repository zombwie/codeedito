'use strict';

const express = require('express');
const config = require('../config');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

let stripe = null;
function getStripe() {
  if (!config.stripe.secretKey) return null;
  if (!stripe) stripe = require('stripe')(config.stripe.secretKey);
  return stripe;
}

router.get('/plans', (req, res) => {
  res.json({
    plans: [
      { id: 'free', name: 'Free', price: 0, features: ['2 servers', '10 devices', 'Push notifications'] },
      { id: 'pro', name: 'Pro', price: 4.99, features: ['10 servers', '100 devices', 'Email + Discord alerts', 'Live map'] },
      { id: 'elite', name: 'Elite', price: 14.99, features: ['Unlimited servers', 'Unlimited devices', 'Webhooks', 'Priority support'] },
    ],
  });
});

router.post('/checkout', requireAuth, async (req, res, next) => {
  try {
    const s = getStripe();
    if (!s) return res.status(503).json({ error: 'billing_not_configured' });
    const plan = String((req.body || {}).plan || 'pro');
    const priceId = config.stripe.priceIds[plan];
    if (!priceId) return res.status(400).json({ error: 'bad_plan' });
    let customerId = req.user.stripe_customer_id;
    if (!customerId) {
      const c = await s.customers.create({ email: req.user.email, metadata: { user_id: String(req.user.id) } });
      customerId = c.id;
      db.prepare('UPDATE users SET stripe_customer_id = ? WHERE id = ?').run(customerId, req.user.id);
    }
    const session = await s.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${config.publicUrl}/app/#/billing/success`,
      cancel_url: `${config.publicUrl}/app/#/billing/cancel`,
      metadata: { user_id: String(req.user.id), plan },
    });
    res.json({ url: session.url });
  } catch (err) { next(err); }
});

router.post('/portal', requireAuth, async (req, res, next) => {
  try {
    const s = getStripe();
    if (!s) return res.status(503).json({ error: 'billing_not_configured' });
    if (!req.user.stripe_customer_id) return res.status(400).json({ error: 'no_customer' });
    const portal = await s.billingPortal.sessions.create({
      customer: req.user.stripe_customer_id,
      return_url: `${config.publicUrl}/app/#/settings`,
    });
    res.json({ url: portal.url });
  } catch (err) { next(err); }
});

// Stripe webhook (mounted at /billing/webhook BEFORE express.json in index.js)
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const s = getStripe();
  if (!s || !config.stripe.webhookSecret) return res.status(503).end();
  let event;
  try {
    event = s.webhooks.constructEvent(req.body, req.headers['stripe-signature'], config.stripe.webhookSecret);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const sess = event.data.object;
        const userId = parseInt(sess.metadata?.user_id || '0', 10);
        const plan = sess.metadata?.plan || 'pro';
        if (userId) {
          db.prepare('UPDATE users SET plan = ?, stripe_subscription_id = ? WHERE id = ?').run(plan, sess.subscription || null, userId);
        }
        break;
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = event.data.object;
        const u = db.prepare('SELECT id FROM users WHERE stripe_subscription_id = ?').get(sub.id);
        if (u) {
          const newPlan = sub.status === 'active' ? planFromPriceId(sub.items?.data?.[0]?.price?.id) : 'free';
          db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(newPlan, u.id);
        }
        break;
      }
    }
  } catch (err) {
    console.error('[stripe webhook]', err);
  }
  res.json({ received: true });
});

function planFromPriceId(id) {
  if (id === config.stripe.priceIds.elite) return 'elite';
  if (id === config.stripe.priceIds.pro) return 'pro';
  return 'free';
}

module.exports = router;
