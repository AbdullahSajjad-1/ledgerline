import React, {useState, useContext, useRef} from 'react'
import { GlobalContext } from '../context/GlobalState';

export const AddTransaction = () => {
  const [text, setText] = useState('');
  const [amount, setAmount] = useState(0);

  const receipt = useRef(null);

  const { addTransaction, error } = useContext(GlobalContext);

  const onSubmit = e => {
    e.preventDefault();

    const newTransaction = {
      text,
      amount: +amount
    }

    addTransaction(newTransaction, receipt.current.files[0]);
    receipt.current.value = ''; // so the next transaction does not get the same file
  }

  return (
    <>
      <h3>Add new transaction</h3>
      <form onSubmit={onSubmit}>
        <div className="form-control">
          <label htmlFor="text">Text</label>
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Enter text..." />
        </div>
        <div className="form-control">
          <label htmlFor="amount"
            >Amount <br />
            (negative - expense, positive - income)</label
          >
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Enter amount..." />
        </div>
        <div className="form-control">
          <label htmlFor="receipt">Receipt <br />
            (optional - JPG, PNG or PDF, up to 5 MB)</label>
          <input type="file" id="receipt" ref={receipt} accept="image/jpeg,image/png,application/pdf" />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn">Add transaction</button>
      </form>
    </>
  )
}
