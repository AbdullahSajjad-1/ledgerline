const http = require('http');
const request = require('supertest');

// A pretend Prometheus and Kubernetes, so the test needs nothing running
let server;
let asked;
let broken;

const value = number => ({ data: { result: number === null ? [] : [{ value: [0, String(number)] }] } });
const pod = (name, app, podIP, status, metadata) => ({
  metadata: { name, labels: { app }, creationTimestamp: new Date(Date.now() - 60000), ...metadata },
  status: { podIP, containerStatuses: [{ ready: false, restartCount: 0, state: {}, ...status }] }
});
const PODS = [
  pod('web-1', 'web', '10.0.0.1', { ready: true }),
  pod('api-1', 'api', '10.0.0.2', { ready: true }),
  pod('api-2', 'api', '10.0.0.3', { restartCount: 2 }),
  pod('api-3', 'api', '10.0.0.4', {}),
  pod('mongo-0', 'mongo', '10.0.0.5', { ready: true }, { deletionTimestamp: new Date() })
];
const answer = question => {
  if(question.startsWith('sum by (instance)')) return { data: { result: [{ metric: { instance: '10.0.0.2:5000' }, value: [0, '21'] }] } };
  if(question.endsWith('== 1)')) return value(2);
  if(question.endsWith('== 0)')) return value(1);
  if(question.includes('5..')) return value('NaN'); // what Prometheus says when there were no requests
  return value(0.25);
};

beforeAll(done => {
  server = http.createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    asked.push(pathname);
    if(broken) return res.writeHead(500).end();
    if(pathname === '/api/v1/namespaces/staging/pods') return res.end(JSON.stringify({ items: PODS }));

    res.end(JSON.stringify(pathname === '/api/v1/alerts' ? { data: { alerts: [
      { state: 'firing', labels: { alertname: 'ApiDown', environment: 'staging' }, annotations: { summary: 'The API is not answering' } },
      { state: 'pending', labels: { alertname: 'SlowRequests', environment: 'staging' }, annotations: { summary: 'Slow' } },
      { state: 'firing', labels: { alertname: 'HighErrorRate', environment: 'production' }, annotations: { summary: 'Failing' } }
    ] } } : answer(searchParams.get('query'))));
  }).listen(0, done);
});

afterAll(done => { server.close(done); });

// Loads the app again with other settings, because it reads them when it starts
const getSystem = async settings => {
  let app;
  const before = { ...process.env };
  Object.assign(process.env, settings);
  jest.isolateModules(() => { app = require('../app'); });

  const first = await request(app).get('/api/v1/system');
  await request(app).get('/api/v1/system');
  process.env = before;

  return first;
};

beforeEach(() => {
  asked = [];
  broken = false;
});

test('reports the release, and the numbers and alerts of its own environment', async () => {
  const PROMETHEUS_URL = `http://localhost:${server.address().port}`;
  const res = await getSystem({ PROMETHEUS_URL, ENVIRONMENT: 'staging', RELEASE: 'abc123', INSTANCE_ID: 'i-1', AWS_REGION: 'ap-southeast-2' });

  expect(res.status).toBe(200);
  expect(res.body.data).toMatchObject({ environment: 'staging', release: 'abc123', database: false, receipts: false });
  expect(res.body.data.aws).toEqual({ region: 'ap-southeast-2', instanceId: 'i-1' });
  expect(res.body.data.monitoring).toEqual({
    healthy: 2,
    failing: 1,
    requestsPerSecond: 0.25,
    failedShare: null,
    slowestSeconds: 0.25,
    alerts: [{ name: 'ApiDown', summary: 'The API is not answering' }]
  });
  // Two visits, but Prometheus was only asked once: the alerts and six questions
  expect(asked).toHaveLength(7);
  expect(res.body.data.pods).toBeNull();
});

test('lists the pods, and how many requests each API copy answered', async () => {
  const url = `http://localhost:${server.address().port}`;
  const res = await getSystem({ PROMETHEUS_URL: url, KUBERNETES_API: url, ENVIRONMENT: 'staging' });

  expect(res.body.data.pods.map(({ name, state, answered }) => [name, state, answered])).toEqual([
    ['web-1', 'Running', null],
    ['api-1', 'Running', 21],
    ['api-2', 'Failing', 0],
    ['api-3', 'Starting', 0],
    ['mongo-0', 'Stopping', null]
  ]);
  expect(res.body.data.pods[0].ageSeconds).toBeGreaterThanOrEqual(60);
  expect(res.text).not.toContain('10.0.0'); // addresses stay private
});

test('still answers when Prometheus and Kubernetes do not', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const url = `http://localhost:${server.address().port}`;
  broken = true;
  const res = await getSystem({ PROMETHEUS_URL: url, KUBERNETES_API: url });

  expect(res.status).toBe(200);
  expect(res.body.data).toMatchObject({ monitoring: null, pods: null });
  expect(log).toHaveBeenCalledWith('Walkthrough page: Prometheus answered 500');
  expect(log).toHaveBeenCalledWith('Walkthrough page: Kubernetes answered 500');
  log.mockRestore();
});

test('works without either, as on a laptop', async () => {
  const res = await getSystem({});

  expect(res.body.data).toMatchObject({ environment: 'local', release: null, aws: null, monitoring: null, pods: null });
  expect(asked).toEqual([]);
});
