import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { LiveStatus } from './LiveStatus';
import { PodMap } from './PodMap';
import { getSteps } from './steps';

const quiet = 'No recent requests';

// Live numbers that some steps show. Returns a name and a value.
const FACTS = {
  answeredBy: ({ answeredBy }) => ['This page was just answered by', answeredBy],
  receipts: ({ receipts }) => ['Receipts in S3', receipts ? 'On' : 'Off'],
  database: ({ database }) => ['Database', database ? 'Connected' : 'Not connected'],
  requests: ({ monitoring }) => monitoring && ['Requests', `${(monitoring.requestsPerSecond || 0).toFixed(1)} per second`],
  failed: ({ monitoring }) => monitoring && ['Failed requests', monitoring.failedShare === null ? quiet : `${(monitoring.failedShare * 100).toFixed(1)}%`],
  speed: ({ monitoring }) => monitoring && ['95% answered within', monitoring.slowestSeconds === null ? quiet : `${Math.ceil(monitoring.slowestSeconds * 1000)} ms`]
};

// samePage: the link opens this same step on another site
const Todo = ({ text, link, samePage, command, number }) => (
  <li>
    <p>{text}</p>
    {link && (link[1]
      ? <a className="open" href={samePage ? `${link[1]}/#walkthrough-${number}` : link[1]} target="_blank" rel="noopener noreferrer">{link[0]}</a>
      : <span className="muted">{link[0]}: only when this runs on AWS</span>)}
    {command && <pre tabIndex="0" title="Click to select, then copy">{command}</pre>}
  </li>
);

// number comes from the address (#walkthrough-3), so every step has its own link
export const Walkthrough = ({ number }) => {
  const [system, setSystem] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let open = true;

    const update = async () => {
      try {
        const res = await axios.get('/api/v1/system');
        if(!open) return;
        setSystem(res.data.data);
        setFailed(false);
      } catch (err) {
        if(open) setFailed(true);
      }
    };

    update();
    const timer = setInterval(update, 3000);

    return () => {
      open = false;
      clearInterval(timer);
    };
  }, []);

  const steps = getSteps(system && system.aws);
  const current = Math.min(Math.max(number, 1), steps.length);
  const { title, about, picture, map, live = [], todo, result } = steps[current - 1];
  useEffect(() => { document.documentElement.scrollTop = 0; }, [current]); // each step starts at its top

  const facts = system ? live.map(name => FACTS[name](system)).filter(Boolean) : [];

  return (
    <div className="container wide">
      <LiveStatus system={system} failed={failed} />

      <div className="walkthrough">
        <nav aria-label="Steps">
          <ol>
            {steps.map((step, i) => (
              <li key={step.title}>
                <a href={`#walkthrough-${i + 1}`} aria-current={i + 1 === current ? 'step' : undefined}>{step.title}</a>
              </li>
            ))}
          </ol>
        </nav>

        <section className="step">
          <p className="muted">Step {current} of {steps.length}</p>
          <h2>{title}</h2>
          <p>{about}</p>
          {picture && <a href={picture} target="_blank" rel="noopener noreferrer"><img src={picture} alt="Diagram of the whole system, from our laptops to the AWS server" /></a>}

          {map && system && <PodMap pods={system.pods} />}

          {facts.length > 0 && (
            <dl className="facts">
              {facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
            </dl>
          )}

          <h4>Do this</h4>
          <ol className="todo">{todo.map(item => <Todo key={item.text} number={current} {...item} />)}</ol>

          <h4>You should see</h4>
          <p>{result}</p>

          <div className="turn">
            {current > 1 && <a href={`#walkthrough-${current - 1}`}>Back</a>}
            {current < steps.length && <a className="next" href={`#walkthrough-${current + 1}`}>Next: {steps[current].title}</a>}
          </div>
        </section>
      </div>
    </div>
  );
};
