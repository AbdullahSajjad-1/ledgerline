// What the Walkthrough page says, in order. Each step has things to do, some with a link
// to open or a command to run, and what you should see afterwards.

const REPO = 'https://github.com/AbdullahSajjad-1/ledgerline';

// Everything runs on one machine, on different ports. REACT_APP_SERVER is for previewing
// the page on a laptop with links to the real server.
const host = process.env.REACT_APP_SERVER || window.location.hostname;
const onLaptop = host === 'localhost' || host === '127.0.0.1';
const at = (serverPort, laptopPort) => `http://${host}:${onLaptop ? laptopPort : serverPort}`;

const STAGING = at(30081, 8081);
const PRODUCTION = onLaptop ? 'http://localhost:8080' : `http://${host}`;
const GRAFANA = `${at(30030, 3001)}/d/ledgerline`;
const PROMETHEUS = `${at(30090, 9090)}/alerts`;

const kubectl = 'sudo k3s kubectl';

// Pages in the AWS website. You have to be signed in to our AWS account to open them.
const awsLinks = aws => {
  if(!aws) return {};
  const { region, instanceId, bucket } = aws;
  const site = `https://${region}.console.aws.amazon.com`;
  const folder = name => `${site}/s3/buckets/${bucket}?region=${region}&prefix=${name}/&tab=objects`;

  return {
    server: `${site}/ec2/home?region=${region}#InstanceDetails:instanceId=${instanceId}`,
    terminal: `${site}/systems-manager/session-manager/${instanceId}?region=${region}`,
    receipts: folder('receipts'),
    backups: folder('backups/production')
  };
};

export const getSteps = aws => {
  const { server, terminal, receipts, backups } = awsLinks(aws);

  return [
    {
      title: 'Meet the app',
      about: 'An expense tracker with a React website, an API and a MongoDB database. It runs twice on the same server: staging is for testing, and production is the one everyone uses.',
      picture: `${REPO.replace('github.com', 'raw.githubusercontent.com')}/dev/docs/architecture.png`,
      todo: [
        { text: 'Add a transaction in staging.', link: ['Open staging', STAGING] },
        { text: 'Look for it in production.', link: ['Open production', PRODUCTION] }
      ],
      result: 'It is only in staging. Each one has its own database, so testing never touches real data.'
    },
    {
      title: 'A change gets checked',
      about: 'Every change is a pull request. It has to pass the tests, and a teammate has to approve it, before it can be merged.',
      todo: [
        { text: 'Open the newest merged pull request and scroll to the end.', link: ['Open pull requests', `${REPO}/pulls?q=is%3Apr+is%3Amerged`] }
      ],
      result: 'A teammate’s approval, and green checks for lint, tests and build.'
    },
    {
      title: 'It deploys itself',
      about: 'Merging into staging starts the pipeline. It builds the Docker images, signs in to AWS without a stored key, releases them and checks that they work. Production later gets those same images.',
      todo: [
        { text: 'Merge the pull request that is waiting for staging.', link: ['Open waiting pull requests', `${REPO}/pulls`] },
        { text: 'Click the newest run and watch each job finish.', link: ['Open the pipeline', `${REPO}/actions/workflows/cd.yml`] },
        { text: 'Keep this page open on staging.', link: ['Open this step on staging', STAGING], samePage: true }
      ],
      result: 'After about 3 minutes every job is green, and the commit at the top of this page changes by itself.'
    },
    {
      title: 'The server on AWS',
      about: 'One EC2 server runs everything. Nobody set it up by hand: Terraform created the server, its network, its permissions and the storage.',
      todo: [
        { text: 'Check that the server is running.', link: ['Open the server in AWS', server] },
        { text: 'On that page, open the Security tab and read the inbound rules.' }
      ],
      result: 'Port 80 is open to everyone. Staging, Grafana and Prometheus are open only to the team. There is no SSH port to attack.'
    },
    {
      title: 'Kubernetes keeps it running',
      about: 'The app runs as small containers called pods. Kubernetes always keeps the number we asked for, so it replaces any that fail. This is what is running right now:',
      map: true,
      todo: [
        { text: 'Open a terminal on the server. It goes through AWS, not SSH.', link: ['Open the server terminal', terminal] },
        { text: 'List everything that is running. The names match the map.', command: `${kubectl} get pods -A` },
        { text: 'Delete one copy of the API in staging.', command: `${kubectl} -n staging delete $(${kubectl} -n staging get pod -l app=api -o name | head -1)` },
        { text: 'Watch the map on staging.', link: ['Open this step on staging', STAGING], samePage: true }
      ],
      result: 'The deleted copy is stopping, and a new one is starting. It is running after about 15 seconds. The site still works.'
    },
    {
      title: 'Traffic is shared',
      about: 'This is load balancing. In production, Traefik receives visitors on port 80. Kubernetes then shares the requests between the healthy copies of the website and the API. With only one server, we do not need a separate AWS load balancer.',
      map: true,
      live: ['answeredBy'],
      todo: [
        { text: 'Keep this page open on staging, and note how many requests each API copy has answered.', link: ['Open this step on staging', STAGING], samePage: true },
        { text: 'In the server terminal, send 40 requests.', command: 'for i in $(seq 40); do curl -s -o /dev/null http://$(hostname -I | cut -d" " -f1):30081/api/v1/transactions; done' }
      ],
      result: 'After about 10 seconds both API copies have gone up by roughly the same amount. The name of the copy that answered this page also keeps changing.'
    },
    {
      title: 'Where the data is',
      about: 'MongoDB keeps every transaction. It runs inside Kubernetes with its own disk space, so updating the app does not touch the data. It cannot be reached from the internet.',
      live: ['database'],
      todo: [
        { text: 'Add a transaction in staging.', link: ['Open staging', STAGING] },
        { text: 'In the server terminal, read the database.', command: `${kubectl} -n staging exec mongo-0 -- mongosh --quiet expensetracker --eval 'db.transactions.find()'` },
        { text: 'See the disk space it uses.', command: `${kubectl} -n staging get pvc` }
      ],
      result: 'Your transaction is in the list, and the disk space says Bound, which means it is in use.'
    },
    {
      title: 'Files are kept in S3',
      about: 'Receipts and daily database backups are stored in a private S3 bucket, outside the server. They are deleted after 7 days.',
      live: ['receipts'],
      todo: [
        { text: 'Add a transaction in staging and attach a photo.', link: ['Open staging', STAGING] },
        { text: 'Find the photo in the bucket. It is named after its transaction.', link: ['Open receipts in S3', receipts] },
        { text: 'In the server terminal, back up the production database.', command: `${kubectl} -n production create job --from=cronjob/mongo-backup backup-$(date +%s)` },
        { text: 'Find the backup in the bucket.', link: ['Open backups in S3', backups] }
      ],
      result: 'Both files are in the bucket. Neither has a public link.'
    },
    {
      title: 'Watch it live',
      about: 'Prometheus reads numbers from every copy of the API every 10 seconds and checks the alert rules. Grafana turns the numbers into charts.',
      live: ['requests', 'failed', 'speed'],
      todo: [
        { text: 'Look at the charts.', link: ['Open Grafana', GRAFANA] },
        { text: 'Add and delete a few transactions, then look again.', link: ['Open staging', STAGING] },
        { text: 'Look at the three alert rules.', link: ['Open Prometheus', PROMETHEUS] }
      ],
      result: 'The charts move as you use the app. All three alerts are green.'
    },
    {
      title: 'Break it, then recover',
      about: 'A bad release should not take the site down. Here we release a version that never answers its health check.',
      map: true,
      todo: [
        { text: 'Keep this page open on staging.', link: ['Open this step on staging', STAGING], samePage: true },
        { text: 'In the server terminal, release the broken version.', command: `${kubectl} -n staging set image deployment/api api=nginx:alpine` },
        { text: 'Wait about a minute. The top of this page turns red and the new copy is failing, but staging still works.', link: ['See the alert in Prometheus', PROMETHEUS] },
        { text: 'Go back to the last good release.', command: `${kubectl} -n staging rollout status deployment/api --timeout=5s || ${kubectl} -n staging rollout undo deployment/api` }
      ],
      result: 'The page turns green again. Visitors noticed nothing, because Kubernetes keeps the old copies until the new one is healthy. The pipeline does this rollback by itself.'
    },
    {
      title: 'Grow when it is busy',
      about: 'Production starts with 2 copies of the API. When they get busy, Kubernetes adds more, up to 5.',
      map: true,
      todo: [
        { text: 'Keep this page open on production.', link: ['Open this step on production', PRODUCTION], samePage: true },
        { text: 'In the terminal of a Mac, not the server, send it traffic for 2 minutes.', command: `ab -t 120 -n 1000000 -c 200 ${PRODUCTION}/api/v1/transactions` },
        { text: 'In the server terminal, see how busy the copies are.', command: `${kubectl} -n production get hpa` }
      ],
      result: 'In about a minute and a half, the API grows from 2 copies towards 5. About 6 minutes after the traffic stops, it is back to 2.'
    }
  ];
};
