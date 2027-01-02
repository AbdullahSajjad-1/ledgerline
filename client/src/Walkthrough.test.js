import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import '@testing-library/jest-dom/extend-expect';
import axios from 'axios';
import App from './App';

jest.mock('axios');

const healthy = {
  environment: 'staging',
  release: '164e7ccc2027d6a24ecdc6caa7830819596930fe',
  answeredBy: 'api-988cc585f-lctlc',
  database: true,
  receipts: true,
  aws: { region: 'ap-southeast-2', instanceId: 'i-1', bucket: 'my-bucket' },
  monitoring: { healthy: 2, failing: null, requestsPerSecond: 1.26, failedShare: 0, slowestSeconds: 0.0048, alerts: [] },
  pods: [
    { name: 'web-1', app: 'web', state: 'Running', ageSeconds: 7500, answered: null },
    { name: 'api-1', app: 'api', state: 'Running', ageSeconds: 90, answered: 21 },
    { name: 'api-2', app: 'api', state: 'Failing', ageSeconds: 40, answered: 0 }
  ]
};
const answer = data => axios.get.mockResolvedValue({ data: { data } });
const goTo = async hash => {
  await act(async () => {
    window.location.hash = hash;
    fireEvent(window, new HashChangeEvent('hashchange'));
  });
};
const open = async step => {
  let view;
  window.location.hash = `#walkthrough-${step}`;
  await act(async () => { view = render(<App />); });
  return view;
};

beforeEach(() => jest.useFakeTimers());

afterEach(() => {
  jest.useRealTimers();
  window.location.hash = '';
});

test('the AWS buttons open our own server and bucket', async () => {
  answer(healthy);
  const { getByText } = await open(4);

  const aws = 'https://ap-southeast-2.console.aws.amazon.com';
  expect(getByText('Open the server in AWS')).toHaveAttribute('href', `${aws}/ec2/home?region=ap-southeast-2#InstanceDetails:instanceId=i-1`);

  await goTo('#walkthrough-8');
  expect(getByText('Open receipts in S3')).toHaveAttribute('href', `${aws}/s3/buckets/my-bucket?region=ap-southeast-2&prefix=receipts/&tab=objects`);
});

test('says so when it is not running on AWS', async () => {
  answer({ ...healthy, aws: null, monitoring: null });
  const { getByText, getByRole } = await open(4);

  expect(getByText('Open the server in AWS: only when this runs on AWS')).toBeInTheDocument();
  expect(getByRole('status')).toHaveTextContent('monitoring is not answering');
});

test('the bar turns red by itself when an alert fires', async () => {
  answer(healthy);
  const { getByRole } = await open(10);
  expect(getByRole('status')).toHaveTextContent('Healthy, no alerts');
  expect(getByRole('status')).toHaveTextContent('commit 164e7cc');

  answer({
    ...healthy,
    monitoring: { ...healthy.monitoring, failing: 1, alerts: [{ name: 'ApiDown', summary: 'The API is not answering' }] }
  });
  await act(async () => { jest.advanceTimersByTime(3000); });

  expect(getByRole('status')).toHaveClass('bad');
  expect(getByRole('status')).toHaveTextContent('ApiDown: The API is not answering');
  expect(getByRole('status')).toHaveTextContent('2 healthy, 1 failing');

  axios.get.mockRejectedValue(new Error('Network Error'));
  await act(async () => { jest.advanceTimersByTime(3000); });
  expect(getByRole('status')).toHaveTextContent('Trying again');
});

test('the map shows every pod, its state and how many requests it answered', async () => {
  answer(healthy);
  const { getByText, queryByText } = await open(5);

  expect(getByText('web-1').closest('li')).toHaveTextContent('Running2 h 5 min old');
  expect(getByText('web-1').closest('li')).not.toHaveTextContent('requests');
  expect(getByText('api-1').closest('li')).toHaveTextContent('21 requests answered');
  expect(getByText('api-2').closest('li')).toHaveClass('failing');
  expect(getByText('Open this step on staging').getAttribute('href')).toMatch(/#walkthrough-5$/);

  answer({ ...healthy, pods: null });
  await act(async () => { jest.advanceTimersByTime(3000); });
  expect(queryByText('api-1')).toBeNull();
  expect(getByText(/only works inside Kubernetes/)).toBeInTheDocument();
});

test('moves between the steps and back to the expenses', async () => {
  answer(healthy);
  const { getByText, queryByText } = await open(1);
  expect(getByText('Step 1 of 11')).toBeInTheDocument();
  expect(getByText('Next: A change gets checked')).toHaveAttribute('href', '#walkthrough-2');
  expect(queryByText('Back')).toBeNull();

  await goTo('#walkthrough-9');
  expect(getByText('1.3 per second')).toBeInTheDocument();
  expect(getByText('5 ms')).toBeInTheDocument();

  await goTo('#walkthrough-99');
  expect(getByText('Step 11 of 11')).toBeInTheDocument();

  answer([]);
  await goTo('#expenses');
  expect(getByText('Your Balance')).toBeInTheDocument();
});
