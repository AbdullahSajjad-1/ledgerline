import React from 'react';
import { act, fireEvent, render, waitForElement } from '@testing-library/react';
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

describe('adding a transaction with a receipt', () => {
  const addWithReceipt = async file => {
    axios.get.mockResolvedValue({ data: { data: [] } });
    axios.post.mockResolvedValue({ data: { data: { _id: '7', text: 'Lunch', amount: -12 } } });

    let view;
    await act(async () => { view = render(<App />); });
    const input = view.getByLabelText(/Receipt/);
    Object.defineProperty(input, 'files', { value: [file] });
    await act(async () => { fireEvent.click(view.getByText('Add transaction')); });
    return view;
  };

  beforeEach(() => jest.resetAllMocks());

  test('uploads the file and shows a link to it', async () => {
    const file = new File(['x'], 'lunch.png', { type: 'image/png' });
    axios.put.mockResolvedValue({
      data: { data: { _id: '7', text: 'Lunch', amount: -12, receiptType: 'image/png' } }
    });

    const { getByText } = await addWithReceipt(file);

    expect(getByText('receipt')).toHaveAttribute('href', '/api/v1/transactions/7/receipt');
    expect(axios.put).toHaveBeenCalledWith('/api/v1/transactions/7/receipt', file, { headers: { 'Content-Type': 'image/png' } });
  });

  test('keeps the transaction and says why when the upload fails', async () => {
    axios.put.mockRejectedValue({ response: { data: { error: 'Receipts are not set up on this server' } } });

    const { getByText, getByRole } = await addWithReceipt(new File(['x'], 'lunch.png', { type: 'image/png' }));

    expect(getByText('Lunch')).toBeInTheDocument();
    expect(getByRole('alert')).toHaveTextContent('Saved without the receipt: Receipts are not set up on this server');
  });

  test('saves nothing when the file is too large', async () => {
    const file = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 6 * 1024 * 1024 });

    const { getByRole } = await addWithReceipt(file);

    expect(getByRole('alert')).toHaveTextContent('larger than 5 MB');
    expect(axios.post).not.toHaveBeenCalled();
  });
});
