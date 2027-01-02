const mongoose = require('mongoose');
const request = require('supertest');

// A pretend bucket, so the tests need no AWS account
jest.mock('../config/s3');
const s3 = require('../config/s3');

const app = require('../app');
const Transaction = require('../models/Transaction');

const TEST_DB = process.env.TEST_MONGO_URI || 'mongodb://localhost:27017/ledgerline_test';
const API = '/api/v1/transactions';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

let bucket;
let transaction;

beforeAll(() => mongoose.connect(`${TEST_DB}_receipts`, {
  useNewUrlParser: true,
  useCreateIndex: true,
  useUnifiedTopology: true,
  serverSelectionTimeoutMS: 4000
}));

beforeEach(async () => {
  bucket = {};
  s3.enabled.mockReturnValue(true);
  s3.saveReceipt.mockImplementation(async (id, file) => { bucket[id] = file; });
  s3.readReceipt.mockImplementation(async id => bucket[id] || null);
  s3.deleteReceipt.mockImplementation(async id => { delete bucket[id]; });

  await Transaction.deleteMany({});
  transaction = await Transaction.create({ text: 'Lunch', amount: -12 });
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const upload = (file, id = transaction.id) =>
  request(app).put(`${API}/${id}/receipt`).set('Content-Type', 'image/png').send(file);

test('saves a receipt and gives the same file back', async () => {
  const saved = await upload(PNG);
  expect(saved.status).toBe(200);
  expect(saved.body.data).toMatchObject({ text: 'Lunch', receiptType: 'image/png' });

  const res = await request(app).get(`${API}/${transaction.id}/receipt`);
  expect(res.status).toBe(200);
  expect(res.headers['content-type']).toBe('image/png');
  expect(res.headers['x-content-type-options']).toBe('nosniff');
  expect(res.body).toEqual(PNG);
});

test('rejects a web page that claims to be an image', async () => {
  const res = await upload(Buffer.from('<script>alert(1)</script>'));

  expect(res.status).toBe(400);
  expect(bucket).toEqual({});
});

test('rejects a file over 5 MB', async () => {
  const res = await upload(Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]));

  expect(res.status).toBe(413);
  expect(res.body.error).toBe('The receipt is larger than 5 MB');
  expect(bucket).toEqual({});
});

test('returns 404 for an unknown transaction, and when there is no receipt', async () => {
  expect((await upload(PNG, new mongoose.Types.ObjectId())).status).toBe(404);
  expect((await request(app).get(`${API}/${transaction.id}/receipt`)).status).toBe(404);
});

test('a new transaction cannot claim to have a receipt', async () => {
  const res = await request(app).post(API).send({ text: 'Fake', amount: 1, receiptType: 'text/html' });

  expect(res.status).toBe(201);
  expect(res.body.data.receiptType).toBeUndefined();
});

test('deleting a transaction deletes its receipt', async () => {
  await upload(PNG);
  await request(app).delete(`${API}/${transaction.id}`);

  expect(bucket).toEqual({});
});

test('a transaction can still be deleted when S3 is down', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  await upload(PNG);
  s3.deleteReceipt.mockRejectedValue(new Error('S3 is down'));

  const res = await request(app).delete(`${API}/${transaction.id}`);

  expect(res.status).toBe(200);
  expect(await Transaction.countDocuments()).toBe(0);
  log.mockRestore();
});

test('says so when receipts are not set up', async () => {
  s3.enabled.mockReturnValue(false);

  expect((await upload(PNG)).status).toBe(503);
});
