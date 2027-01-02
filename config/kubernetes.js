// Lists the app's pods, for the map on the Walkthrough page. Off unless KUBERNETES_API is set.
const { readFile } = require('fs/promises');

// Kubernetes puts this in every pod. Ours can only list pods in its own namespace, and
// cannot change anything (k8s/base/api-access.yaml).
const TOKEN = '/var/run/secrets/kubernetes.io/serviceaccount/token';
const PODS = `/api/v1/namespaces/${process.env.ENVIRONMENT}/pods?labelSelector=${encodeURIComponent('app in (web,api,mongo)')}`;

const stateOf = ({ metadata, status }) => {
  const [container] = status.containerStatuses || [];

  if(metadata.deletionTimestamp) return 'Stopping';
  if(!container) return 'Starting';
  if(container.ready) return 'Running';
  return container.restartCount > 0 || /BackOff|Err/.test(container.state.waiting && container.state.waiting.reason) ? 'Failing' : 'Starting';
};

exports.listPods = async () => {
  if(!process.env.KUBERNETES_API) return null;

  const token = await readFile(TOKEN, 'utf8').catch(() => ''); // read every time, because it changes
  const res = await fetch(process.env.KUBERNETES_API + PODS, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(3000)
  });
  if(!res.ok) throw new Error(`Kubernetes answered ${res.status}`);

  return (await res.json()).items.map(pod => ({
    name: pod.metadata.name,
    app: pod.metadata.labels.app,
    state: stateOf(pod),
    ageSeconds: Math.max(0, Math.round((Date.now() - new Date(pod.metadata.creationTimestamp)) / 1000)),
    address: pod.status.podIP
  }));
};
