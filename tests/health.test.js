const mongoose = require('mongoose');
const request = require('supertest');

const app = require('../app');

const TEST_DB = process.env.TEST_MONGO_URI || 'mongodb://localhost:27017/ledgerline_test';

afterEach(() => mongoose.disconnect());

test('/health is ok even without a database', async () => {
  const res = await request(app).get('/health');

  expect(res.status).toBe(200);
  expect(res.body).toEqual({ status: 'ok' });
});

test('/ready is 503 without a database and 200 once connected', async () => {
  expect((await request(app).get('/ready')).status).toBe(503);

  await mongoose.connect(TEST_DB, {
    useNewUrlParser: true,
    useCreateIndex: true,
    useUnifiedTopology: true,
    serverSelectionTimeoutMS: 4000
  });

  expect((await request(app).get('/ready')).status).toBe(200);
});
