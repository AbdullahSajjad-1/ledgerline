import React from 'react';
import { duration } from '../utils/format';

// In the order a request passes through them
const LAYERS = [['web', 'Website'], ['api', 'API'], ['mongo', 'Database']];

// Every running copy of the app, as Kubernetes sees it
export const PodMap = ({ pods }) => {
  if(!pods) return <p className="muted map-missing">The live map only works inside Kubernetes.</p>;

  return (
    <div className="map">
      {LAYERS.map(([app, title]) => (
        <div className="layer" key={app}>
          <h4>{title}</h4>
          <ul>
            {pods.filter(pod => pod.app === app).map(({ name, state, ageSeconds, answered }) => (
              <li key={name} className={state.toLowerCase()}>
                <code>{name}</code>
                <strong>{state}</strong>
                <span className="muted">{duration(ageSeconds)} old</span>
                {answered !== null && <span className="muted">{answered} requests answered</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};
