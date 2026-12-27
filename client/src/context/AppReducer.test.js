import AppReducer from './AppReducer';

const state = { transactions: [{ _id: '1', amount: 10 }], error: null, loading: true };

test('GET_TRANSACTIONS replaces the list and stops loading', () => {
  const next = AppReducer(state, { type: 'GET_TRANSACTIONS', payload: [{ _id: '2' }] });

  expect(next).toEqual({ transactions: [{ _id: '2' }], error: null, loading: false });
});

test('ADD_TRANSACTION appends without changing the old state', () => {
  const next = AppReducer(state, { type: 'ADD_TRANSACTION', payload: { _id: '2', amount: 5 } });

  expect(next.transactions.map(t => t._id)).toEqual(['1', '2']);
  expect(state.transactions).toHaveLength(1);
});

test('DELETE_TRANSACTION removes the matching one', () => {
  expect(AppReducer(state, { type: 'DELETE_TRANSACTION', payload: '1' }).transactions).toEqual([]);
});
