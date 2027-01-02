const Transaction = require('../models/Transaction');
const s3 = require('../config/s3');

// Looks at the first bytes of the file, because its name and stated type can be faked
const fileType = file => {
  if(file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if(file.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
  if(file.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  return null;
};

const fail = (res, status, error) => res.status(status).json({ success: false, error });

const serverError = (res, err) => {
  console.error(`Receipt error: ${err.name}: ${err.message}`);
  return fail(res, 500, 'Server Error');
};

// @desc    Attach a receipt to a transaction. The request body is the file itself.
// @route   PUT /api/v1/transactions/:id/receipt
// @access  Public
exports.addReceipt = async (req, res, next) => {
  if(!s3.enabled()) return fail(res, 503, 'Receipts are not set up on this server');

  const type = Buffer.isBuffer(req.body) ? fileType(req.body) : null;
  if(!type) return fail(res, 400, 'The receipt must be a JPG, PNG or PDF file');

  try {
    const transaction = await Transaction.findById(req.params.id);
    if(!transaction) return fail(res, 404, 'No transaction found');

    await s3.saveReceipt(transaction.id, req.body, type);
    transaction.receiptType = type;
    await transaction.save();

    return res.status(200).json({ success: true, data: transaction });
  } catch (err) {
    return serverError(res, err);
  }
};

// @desc    Open a transaction's receipt
// @route   GET /api/v1/transactions/:id/receipt
// @access  Public
exports.getReceipt = async (req, res, next) => {
  if(!s3.enabled()) return fail(res, 503, 'Receipts are not set up on this server');

  try {
    const transaction = await Transaction.findById(req.params.id);
    const file = transaction && transaction.receiptType ? await s3.readReceipt(transaction.id) : null;
    if(!file) return fail(res, 404, 'No receipt found');

    // nosniff: the browser must treat the file as the type we checked, never as a web page
    res.set({ 'Content-Type': transaction.receiptType, 'X-Content-Type-Options': 'nosniff' });
    return res.send(file);
  } catch (err) {
    return serverError(res, err);
  }
};

// express.raw stops reading a file that is over the limit and sends the error here
exports.uploadError = (err, req, res, next) =>
  err.type === 'entity.too.large' ? fail(res, 413, 'The receipt is larger than 5 MB') : next(err);
