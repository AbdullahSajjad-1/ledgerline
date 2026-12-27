import React from 'react';
import { render, waitForElement } from '@testing-library/react';
import '@testing-library/jest-dom/extend-expect';
import axios from 'axios';
import App from './App';

jest.mock('axios');

test('loads transactions and shows the balance, income and expense', async () => {
  axios.get.mockResolvedValue({
    data: { data: [{ _id: '1', text: 'Salary', amount: 1500 }, { _id: '2', text: 'Rent', amount: -400 }] }
  });

  const { getByText } = render(<App />);

  await waitForElement(() => getByText('Salary'));
  expect(axios.get).toHaveBeenCalledWith('/api/v1/transactions');
  expect(getByText('$1,100.00')).toBeInTheDocument();
  expect(getByText('$1,500.00')).toBeInTheDocument();
  expect(getByText('$400.00')).toBeInTheDocument();
});
