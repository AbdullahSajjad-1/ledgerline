const mongoose = require('mongoose');
const request = require('supertest');

const app = require('../app');
const Transaction = require('../models/Transaction');

// Always a separate test database: the tests empty it between runs.
const TEST_DB = process.env.TEST_MONGO_URI || 'mongodb://localhost:27017/ledgerline_test';
const API = '/api/v1/transactions';

beforeAll(() => mongoose.connect(TEST_DB, {
  useNewUrlParser: true,
  useCreateIndex: true,
  useUnifiedTopology: true,
  serverSelectionTimeoutMS: 4000
}));

beforeEach(() => Transaction.deleteMany({}));

afterAll(() => mongoose.disconnect());

describe('GET /api/v1/transactions', () => {
  test('returns an empty list when there are none', async () => {
    const res = await request(app).get(API);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, count: 0, data: [] });
  });

  test('returns saved transactions', async () => {
    await Transaction.create([{ text: 'Salary', amount: 500 }, { text: 'Rent', amount: -200 }]);

    const res = await request(app).get(API);

    expect(res.body.count).toBe(2);
    expect(res.body.data.map(t => t.amount).sort((a, b) => a - b)).toEqual([-200, 500]);
  });
});

describe('POST /api/v1/transactions', () => {
  test('saves a transaction', async () => {
    const res = await request(app).post(API).send({ text: 'Coffee', amount: -5 });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ text: 'Coffee', amount: -5 });
    expect(await Transaction.countDocuments()).toBe(1);
  });

  test('rejects a transaction with missing fields', async () => {
    const res = await request(app).post(API).send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.arrayContaining([
      'Please add some text',
      'Please add a positive or negative number'
    ]));
    expect(await Transaction.countDocuments()).toBe(0);
  });
});

describe('DELETE /api/v1/transactions/:id', () => {
  test('removes a transaction', async () => {
    const saved = await Transaction.create({ text: 'Mistake', amount: 1 });

    const res = await request(app).delete(`${API}/${saved._id}`);

    expect(res.status).toBe(200);
    expect(await Transaction.countDocuments()).toBe(0);
  });

  test('returns 404 for an unknown id', async () => {
    const res = await request(app).delete(`${API}/${new mongoose.Types.ObjectId()}`);

    expect(res.status).toBe(404);
  });
});
