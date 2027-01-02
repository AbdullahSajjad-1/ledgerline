import React from 'react';

// Plain links, so a tab can be bookmarked and the back button works
export const Tabs = ({ current }) => (
  <nav className="tabs" aria-label="Pages">
    <a href="#expenses" aria-current={current === 'expenses' ? 'page' : undefined}>Expenses</a>
    <a href="#walkthrough-1" aria-current={current === 'walkthrough' ? 'page' : undefined}>Walkthrough</a>
  </nav>
);
