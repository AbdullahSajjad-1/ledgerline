const request = require('supertest');

const app = require('../app');

test('/metrics counts requests by route pattern and status', async () => {
  // Not a valid id, so this fails without needing a database
  await request(app).delete('/api/v1/transactions/not-an-id');
  await request(app).get('/no-such-page');

  const res = await request(app).get('/metrics');

  expect(res.status).toBe(200);
  expect(res.text).toContain('http_request_duration_seconds_count{method="DELETE",route="/api/v1/transactions/:id",status="500"} 1');
  expect(res.text).toContain('http_request_duration_seconds_count{method="GET",route="unmatched",status="404"} 1');
  expect(res.text).toContain('process_resident_memory_bytes');
});

test('health checks and /metrics itself are not counted', async () => {
  await request(app).get('/health');

  const res = await request(app).get('/metrics');

  expect(res.text).not.toContain('route="/health"');
  expect(res.text).not.toContain('route="/metrics"');
});
