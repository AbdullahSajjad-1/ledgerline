import React, { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { Tabs } from './components/Tabs';
import { Balance } from './components/Balance';
import { IncomeExpenses } from './components/IncomeExpenses';
import { TransactionList } from './components/TransactionList';
import { AddTransaction } from './components/AddTransaction';
import { Walkthrough } from './components/Walkthrough';

import { GlobalProvider } from './context/GlobalState';

import './App.css';

// The part of the address after # says which page is open: #walkthrough-3 is step 3.
// Anything else is the expense tracker.
const stepInAddress = () => {
  const match = window.location.hash.match(/^#walkthrough-(\d+)$/);

  return match ? Number(match[1]) : null;
};

function App() {
  const [step, setStep] = useState(stepInAddress);

  useEffect(() => {
    const onChange = () => setStep(stepInAddress());

    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return (
    <GlobalProvider>
      <Header />
      <Tabs current={step === null ? 'expenses' : 'walkthrough'} />
      {step !== null ? <Walkthrough number={step} /> : (
        <div className="container">
          <Balance />
          <IncomeExpenses />
          <TransactionList />
          <AddTransaction />
        </div>
      )}
    </GlobalProvider>
  );
}

export default App;
