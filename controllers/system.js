const os = require('os');
const mongoose = require('mongoose');
const s3 = require('../config/s3');
const { listPods } = require('../config/kubernetes');

// Kubernetes fills these in (k8s/base/api-deployment.yaml). Laptops have neither.
const environment = process.env.ENVIRONMENT || 'local';
const release = process.env.RELEASE || null;

// Only set on AWS, by scripts/deploy.sh. The page uses these names to link to the AWS website,
// where you still have to sign in.
const aws = process.env.INSTANCE_ID
  ? { region: process.env.AWS_REGION, instanceId: process.env.INSTANCE_ID, bucket: process.env.S3_BUCKET }
  : null;

// The questions are fixed here, so visitors cannot use this page to ask Prometheus anything else
const requests = filter => `sum(rate(http_request_duration_seconds_count{environment="${environment}"${filter}}[2m]))`;
const QUESTIONS = {
  healthy: `count(up{job="api",environment="${environment}"} == 1)`,
  failing: `count(up{job="api",environment="${environment}"} == 0)`,
  requestsPerSecond: requests(''),
  failedShare: `(${requests(',status=~"5.."')} or vector(0)) / ${requests('')}`,
  slowestSeconds: `histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket{environment="${environment}"}[5m])))`
};
const ANSWERED = `sum by (instance) (http_request_duration_seconds_count{environment="${environment}"})`;

const ask = async path => {
  const res = await fetch(process.env.PROMETHEUS_URL + path, { signal: AbortSignal.timeout(3000) });
  if(!res.ok) throw new Error(`Prometheus answered ${res.status}`);

  return (await res.json()).data;
};
const query = async question => (await ask(`/api/v1/query?query=${encodeURIComponent(question)}`)).result;

// Null when there is nothing to report, for example the share of failures without any requests
const askNumber = async question => {
  const [first] = await query(question);
  const number = first ? Number(first.value[1]) : NaN;

  return Number.isFinite(number) ? number : null;
};

const readMonitoring = async () => {
  if(!process.env.PROMETHEUS_URL) return null;

  const names = Object.keys(QUESTIONS);
  const [{ alerts }, answered, ...numbers] = await Promise.all([
    ask('/api/v1/alerts'),
    query(ANSWERED),
    ...names.map(name => askNumber(QUESTIONS[name]))
  ]);

  return {
    numbers: {
      ...Object.fromEntries(names.map((name, i) => [name, numbers[i]])),
      alerts: alerts
        .filter(({ state, labels }) => state === 'firing' && (labels.environment || environment) === environment)
        .map(({ labels, annotations }) => ({ name: labels.alertname, summary: annotations.summary }))
    },
    // How many requests each API copy has answered, by its address
    answered: Object.fromEntries(answered.map(({ metric, value }) => [metric.instance.split(':')[0], Number(value[1])]))
  };
};

// Everyone who has the page open shares one answer for 2 seconds, so a crowd cannot overload
// Prometheus or Kubernetes. The page still works when one of them does not answer.
const share = read => {
  let last = { at: 0, answer: null };

  return () => {
    if(Date.now() - last.at > 2000) {
      const answer = read().catch(err => {
        console.error(`Walkthrough page: ${err.message}`);
        return null;
      });
      last = { at: Date.now(), answer };
    }
    return last.answer;
  };
};
const monitoring = share(readMonitoring);
const pods = share(listPods);

// @desc    What is running right now, for the Walkthrough page
// @route   GET /api/v1/system
// @access  Public
exports.getSystem = async (req, res) => {
  const [watched, running] = await Promise.all([monitoring(), pods()]);

  return res.json({
    success: true,
    data: {
      environment,
      release,
      answeredBy: os.hostname(), // in Kubernetes, the name of the pod
      database: mongoose.connection.readyState === 1,
      receipts: s3.enabled(),
      aws,
      monitoring: watched && watched.numbers,
      pods: running && running.map(({ address, ...pod }) => ({
        ...pod,
        answered: pod.app === 'api' && watched ? watched.answered[address] || 0 : null
      }))
    }
  });
};
