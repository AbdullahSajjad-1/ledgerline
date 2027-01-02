const mongoose = require('mongoose');

const TransactionSchema = new mongoose.Schema({
  text: {
    type: String,
    trim: true,
    required: [true, 'Please add some text']
  },
  amount: {
    type: Number,
    required: [true, 'Please add a positive or negative number']
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  // Set when a receipt is uploaded. The file itself is in S3.
  receiptType: String
});

module.exports = mongoose.model('Transaction', TransactionSchema);