const express = require('express');
const router = express.Router();
const Transaction = require('../models/Transaction');

const SAMPLE_TRANSACTIONS = [
  { type: 'income', date: '2026-12-01', person: 'Ravi Kumar', description: 'Monthly chit payment', amount: 5000 },
  { type: 'income', date: '2026-12-02', person: 'Suresh', description: 'Chit installment', amount: 3000 },
  { type: 'income', date: '2026-12-03', person: 'Mahesh', description: 'Monthly chit payment', amount: 5000 },
  { type: 'income', date: '2026-12-04', person: 'Ramesh', description: 'Partial payment', amount: 2500 },
  { type: 'income', date: '2026-12-05', person: 'Kiran', description: 'Monthly chit payment', amount: 5000 },
  { type: 'income', date: '2026-12-06', person: 'Praveen', description: 'Chit installment', amount: 4000 },
  { type: 'income', date: '2026-12-07', person: 'Naresh', description: 'Monthly chit payment', amount: 5000 },
  { type: 'income', date: '2026-12-08', person: 'Arun', description: 'Partial payment', amount: 2000 },
  { type: 'expense', date: '2026-12-02', person: 'Ravi Kumar', description: 'Chit payout', amount: 10000 },
  { type: 'expense', date: '2026-12-03', person: 'Suresh', description: 'Chit payout', amount: 5000 },
  { type: 'expense', date: '2026-12-04', person: 'Mahesh', description: 'Advance payment', amount: 8000 },
  { type: 'expense', date: '2026-12-05', person: 'Ramesh', description: 'Chit payout', amount: 3000 },
  { type: 'expense', date: '2026-12-06', person: 'Kiran', description: 'Chit payout', amount: 12000 },
  { type: 'expense', date: '2026-12-07', person: 'Praveen', description: 'Advance', amount: 2000 },
  { type: 'expense', date: '2026-12-09', person: 'Naresh', description: 'Chit payout', amount: 5000 },
  { type: 'expense', date: '2026-12-10', person: 'Arun', description: 'Chit payout', amount: 1500 },
];

router.get('/', async (req, res) => {
  try {
    const count = await Transaction.countDocuments();
    if (count === 0) await Transaction.insertMany(SAMPLE_TRANSACTIONS);
    const transactions = await Transaction.find().sort({ date: 1, createdAt: 1 });
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load transactions', error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { type, date, person, description, amount } = req.body;
    const newTx = await Transaction.create({
      type,
      date,
      person: (person || '').trim() || 'General',
      description: description.trim(),
      amount: Number(amount),
    });
    res.status(201).json(newTx);
  } catch (err) {
    res.status(400).json({ message: 'Failed to save transaction', error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { type, date, person, description, amount } = req.body;
    const updated = await Transaction.findByIdAndUpdate(
      req.params.id,
      {
        type,
        date,
        person: (person || '').trim() || 'General',
        description: description.trim(),
        amount: Number(amount),
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Not found' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: 'Failed to update', error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Transaction.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Not found' });
    res.json({ message: 'Deleted', id: req.params.id });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete', error: err.message });
  }
});

module.exports = router;
