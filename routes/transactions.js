const express = require('express');
const router = express.Router();
const { getTransactions, addTransaction, deleteTransaction } = require('../controllers/transactions');
const { addReceipt, getReceipt, uploadError } = require('../controllers/receipts');

router
  .route('/')
  .get(getTransactions)
  .post(addTransaction);

router
  .route('/:id')
  .delete(deleteTransaction);

router
  .route('/:id/receipt')
  .get(getReceipt)
  .put(express.raw({ type: () => true, limit: '5mb' }), addReceipt);

router.use(uploadError);

module.exports = router;
