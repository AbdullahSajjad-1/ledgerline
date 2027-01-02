import React, { createContext, useReducer } from 'react';
import AppReducer from './AppReducer';
import axios from 'axios';

// Initial state
const initialState = {
  transactions: [],
  error: null,
  loading: true
}

// What to tell the user when a request fails. The API sends a message or a list of them.
const MAX_RECEIPT = 5 * 1024 * 1024;
const reason = err => {
  const error = err.response && err.response.data && err.response.data.error;

  return error ? [].concat(error).join('. ') : 'Could not reach the server';
};

// Create context
export const GlobalContext = createContext(initialState);

// Provider component
export const GlobalProvider = ({ children }) => {
  const [state, dispatch] = useReducer(AppReducer, initialState);

  // Actions
  async function getTransactions() {
    try {
      const res = await axios.get('/api/v1/transactions');

      dispatch({
        type: 'GET_TRANSACTIONS',
        payload: res.data.data
      });
    } catch (err) {
      dispatch({
        type: 'TRANSACTION_ERROR',
        payload: reason(err)
      });
    }
  }

  async function deleteTransaction(id) {
    try {
      await axios.delete(`/api/v1/transactions/${id}`);

      dispatch({
        type: 'DELETE_TRANSACTION',
        payload: id
      });
    } catch (err) {
      dispatch({
        type: 'TRANSACTION_ERROR',
        payload: reason(err)
      });
    }
  }

  // receipt is the file the user picked, if any
  async function addTransaction(transaction, receipt) {
    if(receipt && receipt.size > MAX_RECEIPT) {
      dispatch({ type: 'TRANSACTION_ERROR', payload: 'The receipt is larger than 5 MB' });
      return;
    }

    const config = {
      headers: {
        'Content-Type': 'application/json'
      }
    }

    try {
      const res = await axios.post('/api/v1/transactions', transaction, config);
      let saved = res.data.data;
      let problem = null;

      if(receipt) {
        try {
          const upload = await axios.put(`/api/v1/transactions/${saved._id}/receipt`, receipt, {
            headers: { 'Content-Type': receipt.type || 'application/octet-stream' }
          });
          saved = upload.data.data;
        } catch (err) {
          problem = `Saved without the receipt: ${reason(err)}`;
        }
      }

      dispatch({
        type: 'ADD_TRANSACTION',
        payload: saved
      });
      if(problem) dispatch({ type: 'TRANSACTION_ERROR', payload: problem });
    } catch (err) {
      dispatch({
        type: 'TRANSACTION_ERROR',
        payload: reason(err)
      });
    }
  }

  return (<GlobalContext.Provider value={{
    transactions: state.transactions,
    error: state.error,
    loading: state.loading,
    getTransactions,
    deleteTransaction,
    addTransaction
  }}>
    {children}
  </GlobalContext.Provider>);
}