import React from 'react';

// The bar at the top of the walkthrough. It turns red when an alert fires.
export const LiveStatus = ({ system, failed }) => {
  if(failed) return <div className="live bad" role="status"><strong>The API is not answering. Trying again every 3 seconds.</strong></div>;
  if(!system) return <div className="live" role="status">Loading the live status…</div>;

  const { environment, release, monitoring } = system;
  const alerts = monitoring ? monitoring.alerts : [];
  const state = !monitoring ? '' : alerts.length || monitoring.failing ? 'bad' : 'good';

  return (
    <div className={`live ${state}`} role="status">
      <strong>
        {!monitoring && 'No live numbers: monitoring is not answering'}
        {state === 'good' && 'Healthy, no alerts'}
        {state === 'bad' && (alerts.map(({ name, summary }) => `${name}: ${summary}`).join('. ') || 'An API copy is not answering')}
      </strong>
      <span>{environment}</span>
      <span>commit {release ? release.slice(0, 7) : 'not deployed'}</span>
      {monitoring && <span>API copies: {monitoring.healthy || 0} healthy{monitoring.failing > 0 && `, ${monitoring.failing} failing`}</span>}
    </div>
  );
};
