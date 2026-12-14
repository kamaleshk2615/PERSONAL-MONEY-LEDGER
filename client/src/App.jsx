import React, { useState, useEffect, useMemo } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  fetchTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
} from './api';

const formatCurrency = (amount) => {
  const num = Number(amount) || 0;
  const absFormatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(num));
  return num < 0 ? `-${absFormatted}` : absFormatted;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-');
  return `${d}-${m}-${y}`;
};

const formatPdfCurrency = (amount) => {
  const num = Number(amount) || 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(num));
  return `${num < 0 ? '-' : ''}Rs. ${formatted}`;
};

export default function App() {
  const [transactions, setTransactions] = useState([]);
  const [activeTab, setActiveTab] = useState('income');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  const todayISO = new Date().toISOString().split('T')[0];
  const [incForm, setIncForm] = useState({ date: todayISO, person: '', description: '', amount: '' });
  const [expForm, setExpForm] = useState({ date: todayISO, person: '', description: '', amount: '' });

  const [incSearch, setIncSearch] = useState('');
  const [expSearch, setExpSearch] = useState('');
  const [txFilter, setTxFilter] = useState('all');
  const [txPersonFilter, setTxPersonFilter] = useState('all');
  const [txSearch, setTxSearch] = useState('');

  const [personSearch, setPersonSearch] = useState('');
  const [selectedPerson, setSelectedPerson] = useState('Ravi Kumar');
  const [editingTx, setEditingTx] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const { data } = await fetchTransactions();
      setTransactions(data);
    } catch (err) {
      showToast('Could not connect to server on port 5000.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const sortedTransactions = useMemo(() => {
    const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
    let running = 0;
    return sorted.map((tx) => {
      running += tx.type === 'income' ? Number(tx.amount) : -Number(tx.amount);
      return { ...tx, runningBalance: running };
    });
  }, [transactions]);

  const uniquePeople = useMemo(() => {
    const names = new Set(transactions.map((t) => t.person || 'General'));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [transactions]);

  const totalReceived = useMemo(
    () => transactions.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0),
    [transactions]
  );
  const totalSent = useMemo(
    () => transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0),
    [transactions]
  );
  const netBalance = totalReceived - totalSent;

  const handleAdd = async (e, type) => {
    e.preventDefault();
    const form = type === 'income' ? incForm : expForm;
    if (!form.date || !form.description.trim() || Number(form.amount) <= 0) return;

    try {
      const { data } = await createTransaction({
        type,
        date: form.date,
        person: form.person.trim() || 'General',
        description: form.description.trim(),
        amount: Number(form.amount),
      });
      setTransactions((prev) => [...prev, data]);
      if (type === 'income') {
        setIncForm({ date: form.date, person: '', description: '', amount: '' });
        showToast(`Saved ${formatCurrency(data.amount)} received.`);
      } else {
        setExpForm({ date: form.date, person: '', description: '', amount: '' });
        showToast(`Saved ${formatCurrency(data.amount)} sent.`);
      }
    } catch (err) {
      showToast('Failed to save entry.');
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteTransaction(id);
      setTransactions((prev) => prev.filter((t) => t._id !== id));
      showToast('Entry removed.');
    } catch (err) {
      showToast('Failed to remove entry.');
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingTx) return;
    try {
      const { data } = await updateTransaction(editingTx._id, {
        type: editingTx.type,
        date: editingTx.date,
        person: editingTx.person.trim() || 'General',
        description: editingTx.description.trim(),
        amount: Number(editingTx.amount),
      });
      setTransactions((prev) => prev.map((t) => (t._id === data._id ? data : t)));
      setEditingTx(null);
      showToast('Changes saved.');
    } catch (err) {
      showToast('Failed to update entry.');
    }
  };

  const openPersonLedger = (personName) => {
    setSelectedPerson(personName);
    setActiveTab('person');
  };

  const incomeList = useMemo(() => {
    return sortedTransactions
      .filter((t) => t.type === 'income')
      .filter(
        (t) =>
          (t.person || '').toLowerCase().includes(incSearch.toLowerCase()) ||
          (t.description || '').toLowerCase().includes(incSearch.toLowerCase())
      )
      .reverse();
  }, [sortedTransactions, incSearch]);

  const expenseList = useMemo(() => {
    return sortedTransactions
      .filter((t) => t.type === 'expense')
      .filter(
        (t) =>
          (t.person || '').toLowerCase().includes(expSearch.toLowerCase()) ||
          (t.description || '').toLowerCase().includes(expSearch.toLowerCase())
      )
      .reverse();
  }, [sortedTransactions, expSearch]);

  const filteredTransactions = useMemo(() => {
    return sortedTransactions.filter((t) => {
      if (txFilter !== 'all' && t.type !== txFilter) return false;
      if (txPersonFilter !== 'all' && (t.person || 'General') !== txPersonFilter) return false;
      if (txSearch) {
        const q = txSearch.toLowerCase();
        const matchDesc = (t.description || '').toLowerCase().includes(q);
        const matchPerson = (t.person || '').toLowerCase().includes(q);
        if (!matchDesc && !matchPerson) return false;
      }
      return true;
    });
  }, [sortedTransactions, txFilter, txPersonFilter, txSearch]);

  const peopleDirectory = useMemo(() => {
    const map = new Map();
    sortedTransactions.forEach((t) => {
      const p = t.person || 'General';
      if (!map.has(p)) map.set(p, { name: p, received: 0, sent: 0, count: 0 });
      const rec = map.get(p);
      rec.count += 1;
      if (t.type === 'income') rec.received += Number(t.amount);
      else rec.sent += Number(t.amount);
    });
    return Array.from(map.values())
      .filter((p) => p.name.toLowerCase().includes(personSearch.toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [sortedTransactions, personSearch]);

  const personStatement = useMemo(() => {
    const list = sortedTransactions.filter((t) => (t.person || 'General') === selectedPerson);
    let running = 0;
    let recTotal = 0;
    let sentTotal = 0;
    const rows = list.map((t) => {
      const amt = Number(t.amount);
      if (t.type === 'income') {
        recTotal += amt;
        running += amt;
      } else {
        sentTotal += amt;
        running -= amt;
      }
      return { ...t, personRunning: running };
    });
    return { rows, recTotal, sentTotal, balance: recTotal - sentTotal };
  }, [sortedTransactions, selectedPerson]);

  const exportTransactionsPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(18);
    doc.setTextColor(28, 25, 23);
    doc.text('Ledger — Transactions', 14, 18);

    doc.setFontSize(10);
    doc.setTextColor(120, 113, 108);
    const typeLabel = txFilter === 'all' ? 'All' : txFilter === 'income' ? 'Received' : 'Sent';
    doc.text(
      `Generated on ${new Date().toLocaleDateString('en-IN')} | Filter: ${typeLabel} | Person: ${
        txPersonFilter === 'all' ? 'All' : txPersonFilter
      }`,
      14,
      25
    );

    const fRec = filteredTransactions.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
    const fSent = filteredTransactions.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);

    doc.setFontSize(10);
    doc.setTextColor(28, 25, 23);
    doc.text(
      `Received: ${formatPdfCurrency(fRec)}    |    Sent: ${formatPdfCurrency(fSent)}    |    Balance: ${formatPdfCurrency(
        fRec - fSent
      )}`,
      14,
      33
    );

    autoTable(doc, {
      startY: 38,
      head: [['Date', 'Person', 'Description', 'Received', 'Sent', 'Balance']],
      body: filteredTransactions.map((t) => [
        formatDate(t.date),
        t.person || 'General',
        t.description,
        t.type === 'income' ? formatPdfCurrency(t.amount) : '—',
        t.type === 'expense' ? formatPdfCurrency(t.amount) : '—',
        formatPdfCurrency(t.runningBalance),
      ]),
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [13, 148, 136], textColor: 255 },
      columnStyles: {
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right', fontStyle: 'bold' },
      },
    });

    doc.save(`Transactions_Ledger_${todayISO}.pdf`);
    showToast('Downloaded Transactions PDF.');
  };

  const exportPersonPdf = () => {
    if (!selectedPerson) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(18);
    doc.setTextColor(28, 25, 23);
    doc.text(`${selectedPerson} — Account Summary`, 14, 18);

    doc.setFontSize(10);
    doc.setTextColor(120, 113, 108);
    doc.text(`Generated on ${new Date().toLocaleDateString('en-IN')}`, 14, 25);

    doc.setFontSize(10);
    doc.setTextColor(28, 25, 23);
    doc.text(
      `Total Received: ${formatPdfCurrency(personStatement.recTotal)}    |    Total Sent: ${formatPdfCurrency(
        personStatement.sentTotal
      )}    |    Balance: ${formatPdfCurrency(personStatement.balance)}`,
      14,
      33
    );

    autoTable(doc, {
      startY: 38,
      head: [['Date', 'Description', 'Received', 'Sent', 'Balance']],
      body: personStatement.rows.map((t) => [
        formatDate(t.date),
        t.description,
        t.type === 'income' ? formatPdfCurrency(t.amount) : '—',
        t.type === 'expense' ? formatPdfCurrency(t.amount) : '—',
        formatPdfCurrency(t.personRunning),
      ]),
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [13, 148, 136], textColor: 255 },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right', fontStyle: 'bold' },
      },
    });

    doc.save(`${selectedPerson.replace(/\s+/g, '_')}_Statement_${todayISO}.pdf`);
    showToast(`Downloaded ${selectedPerson}'s PDF.`);
  };

  return (
    <div className="min-h-screen bg-[#faf9f6] text-stone-800 pb-16">
      <datalist id="people-datalist">
        {uniquePeople.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      <header className="sticky top-0 z-20 bg-[#faf9f6]/90 backdrop-blur-md border-b border-stone-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm font-bold text-lg">
              ₹
            </div>
            <span className="text-xl font-bold tracking-tight text-stone-900">Ledger</span>
          </div>

          <nav className="flex items-center gap-1 sm:gap-2 bg-stone-200/60 p-1 rounded-2xl">
            {[
              { id: 'income', label: 'Received' },
              { id: 'expense', label: 'Sent' },
              { id: 'transactions', label: 'Transactions' },
              { id: 'person', label: 'People' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8">
        {loading ? (
          <div className="text-center py-20 text-stone-500 text-sm">Loading records from MongoDB...</div>
        ) : (
          <>
            {activeTab === 'income' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-white rounded-3xl p-6 border border-stone-200/70 shadow-xs">
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Total Received</p>
                    <p className="text-3xl font-bold text-emerald-600 mt-1 tabular-nums">
                      {formatCurrency(totalReceived)}
                    </p>
                  </div>
                  <div className="bg-white rounded-3xl p-6 border border-stone-200/70 shadow-xs">
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Entries Recorded</p>
                    <p className="text-3xl font-bold text-stone-800 mt-1 tabular-nums">
                      {transactions.filter((t) => t.type === 'income').length}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => handleAdd(e, 'income')}
                  className="bg-white rounded-3xl p-6 border border-stone-200/70 shadow-xs"
                >
                  <h2 className="text-base font-bold text-stone-800 mb-4">Record Received</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 mb-1.5">Date</label>
                      <input
                        type="date"
                        required
                        value={incForm.date}
                        onChange={(e) => setIncForm({ ...incForm, date: e.target.value })}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/60 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 mb-1.5">Person / Client</label>
                      <input
                        type="text"
                        list="people-datalist"
                        value={incForm.person}
                        onChange={(e) => setIncForm({ ...incForm, person: e.target.value })}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/60 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 mb-1.5">Description</label>
                      <input
                        type="text"
                        required
                        value={incForm.description}
                        onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/60 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 mb-1.5">Amount (₹)</label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        required
                        value={incForm.amount}
                        onChange={(e) => setIncForm({ ...incForm, amount: e.target.value })}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/60 px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-teal-600 focus:bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm py-2.5 px-4 shadow-xs transition-colors cursor-pointer"
                    >
                      + Save Received
                    </button>
                  </div>
                </form>

                <div className="bg-white rounded-3xl border border-stone-200/70 shadow-xs overflow-hidden">
                  <div className="p-5 border-b border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h3 className="font-bold text-stone-800">Received History</h3>
                    <input
                      type="text"
                      value={incSearch}
                      onChange={(e) => setIncSearch(e.target.value)}
                      placeholder="Filter by person or description..."
                      className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 text-sm focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-stone-100 text-xs font-semibold uppercase tracking-wider text-stone-400 bg-stone-50/50">
                          <th className="py-3.5 px-5">Date</th>
                          <th className="py-3.5 px-5">Person</th>
                          <th className="py-3.5 px-5">Description</th>
                          <th className="py-3.5 px-5 text-right">Amount</th>
                          <th className="py-3.5 px-5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 text-sm">
                        {incomeList.map((tx) => (
                          <tr key={tx._id} className="hover:bg-stone-50/70 transition-colors">
                            <td className="py-3.5 px-5 text-stone-500 whitespace-nowrap">{formatDate(tx.date)}</td>
                            <td className="py-3.5 px-5">
                              <button
                                onClick={() => openPersonLedger(tx.person || 'General')}
                                className="font-semibold text-teal-700 hover:underline cursor-pointer"
                              >
                                {tx.person || 'General'}
                              </button>
                            </td>
                            <td className="py-3.5 px-5 text-stone-700">{tx.description}</td>
                            <td className="py-3.5 px-5 text-right font-bold text-emerald-600 tabular-nums">
                              +{formatCurrency(tx.amount)}
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                              <button
                                onClick={() => setEditingTx({ ...tx })}
                                className="text-xs font-semibold text-stone-500 hover:text-stone-900 cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDelete(tx._id)}
                                className="text-xs font-semibold text-rose-500 hover:text-rose-700 cursor-pointer"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'expense' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-white rounded-3xl p-6 border border-stone-200/70 shadow-xs">
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Total Sent</p>
                    <p className="text-3xl font-bold text-rose-600 mt-1 tabular-nums">{formatCurrency(totalSent)}</p>
                  </div>
                  <div className="bg-white rounded-3xl p-6 border border-stone-200/70 shadow-xs">
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Entries Recorded</p>
                    <p className="text-3xl font-bold text-stone-800 mt-1 tabular-nums">
                      {transactions.filter((t) => t.type === 'expense').length}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => handleAdd(e, 'expense')}
                  className="bg-white rounded-3xl p-6 border border-stone-200/70 shadow-xs"
                >
                  <h2 className="text-base font-bold text-stone-800 mb-4">Record Sent</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 mb-1.5">Date</label>
                      <input
                        type="date"
                        required
                        value={expForm.date}
                        onChange={(e) => setExpForm({ ...expForm, date: e.target.value })}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/60 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 mb-1.5">Person / Vendor</label>
                      <input
                        type="text"
                        list="people-datalist"
                        value={expForm.person}
                        onChange={(e) => setExpForm({ ...expForm, person: e.target.value })}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/60 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 mb-1.5">Description</label>
                      <input
                        type="text"
                        required
                        value={expForm.description}
                        onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/60 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 mb-1.5">Amount (₹)</label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        required
                        value={expForm.amount}
                        onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/60 px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-teal-600 focus:bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm py-2.5 px-4 shadow-xs transition-colors cursor-pointer"
                    >
                      - Save Sent
                    </button>
                  </div>
                </form>

                <div className="bg-white rounded-3xl border border-stone-200/70 shadow-xs overflow-hidden">
                  <div className="p-5 border-b border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h3 className="font-bold text-stone-800">Sent History</h3>
                    <input
                      type="text"
                      value={expSearch}
                      onChange={(e) => setExpSearch(e.target.value)}
                      placeholder="Filter by person or description..."
                      className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 text-sm focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-stone-100 text-xs font-semibold uppercase tracking-wider text-stone-400 bg-stone-50/50">
                          <th className="py-3.5 px-5">Date</th>
                          <th className="py-3.5 px-5">Person</th>
                          <th className="py-3.5 px-5">Description</th>
                          <th className="py-3.5 px-5 text-right">Amount</th>
                          <th className="py-3.5 px-5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 text-sm">
                        {expenseList.map((tx) => (
                          <tr key={tx._id} className="hover:bg-stone-50/70 transition-colors">
                            <td className="py-3.5 px-5 text-stone-500 whitespace-nowrap">{formatDate(tx.date)}</td>
                            <td className="py-3.5 px-5">
                              <button
                                onClick={() => openPersonLedger(tx.person || 'General')}
                                className="font-semibold text-teal-700 hover:underline cursor-pointer"
                              >
                                {tx.person || 'General'}
                              </button>
                            </td>
                            <td className="py-3.5 px-5 text-stone-700">{tx.description}</td>
                            <td className="py-3.5 px-5 text-right font-bold text-rose-600 tabular-nums">
                              -{formatCurrency(tx.amount)}
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                              <button
                                onClick={() => setEditingTx({ ...tx })}
                                className="text-xs font-semibold text-stone-500 hover:text-stone-900 cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDelete(tx._id)}
                                className="text-xs font-semibold text-rose-500 hover:text-rose-700 cursor-pointer"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'transactions' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white rounded-3xl p-5 border border-stone-200/70 shadow-xs">
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Received</p>
                    <p className="text-2xl font-bold text-emerald-600 mt-1 tabular-nums">
                      {formatCurrency(totalReceived)}
                    </p>
                  </div>
                  <div className="bg-white rounded-3xl p-5 border border-stone-200/70 shadow-xs">
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Sent</p>
                    <p className="text-2xl font-bold text-rose-600 mt-1 tabular-nums">{formatCurrency(totalSent)}</p>
                  </div>
                  <div className="bg-white rounded-3xl p-5 border border-stone-200/70 shadow-xs">
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Balance</p>
                    <p
                      className={`text-2xl font-bold mt-1 tabular-nums ${
                        netBalance >= 0 ? 'text-stone-900' : 'text-rose-600'
                      }`}
                    >
                      {formatCurrency(netBalance)}
                    </p>
                  </div>
                </div>

                <div className="bg-white rounded-3xl border border-stone-200/70 shadow-xs overflow-hidden">
                  <div className="p-5 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {['all', 'income', 'expense'].map((type) => (
                        <button
                          key={type}
                          onClick={() => setTxFilter(type)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                            txFilter === type
                              ? 'bg-teal-600 text-white'
                              : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                          }`}
                        >
                          {type === 'all' ? 'All' : type === 'income' ? 'Received' : 'Sent'}
                        </button>
                      ))}

                      <select
                        value={txPersonFilter}
                        onChange={(e) => setTxPersonFilter(e.target.value)}
                        className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700"
                      >
                        <option value="all">All People</option>
                        {uniquePeople.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={txSearch}
                        onChange={(e) => setTxSearch(e.target.value)}
                        placeholder="Search..."
                        className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs focus:outline-none focus:border-teal-600"
                      />
                    </div>

                    <button
                      onClick={exportTransactionsPdf}
                      className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Download PDF
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-stone-100 text-xs font-semibold uppercase tracking-wider text-stone-400 bg-stone-50/50">
                          <th className="py-3.5 px-5">Date</th>
                          <th className="py-3.5 px-5">Person</th>
                          <th className="py-3.5 px-5">Description</th>
                          <th className="py-3.5 px-5 text-right">Received</th>
                          <th className="py-3.5 px-5 text-right">Sent</th>
                          <th className="py-3.5 px-5 text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 text-sm">
                        {filteredTransactions.map((tx) => (
                          <tr key={tx._id} className="hover:bg-stone-50/70 transition-colors">
                            <td className="py-3.5 px-5 text-stone-500 whitespace-nowrap">{formatDate(tx.date)}</td>
                            <td className="py-3.5 px-5">
                              <button
                                onClick={() => openPersonLedger(tx.person || 'General')}
                                className="font-semibold text-teal-700 hover:underline cursor-pointer"
                              >
                                {tx.person || 'General'}
                              </button>
                            </td>
                            <td className="py-3.5 px-5 text-stone-700">{tx.description}</td>
                            <td className="py-3.5 px-5 text-right font-semibold text-emerald-600 tabular-nums">
                              {tx.type === 'income' ? formatCurrency(tx.amount) : '—'}
                            </td>
                            <td className="py-3.5 px-5 text-right font-semibold text-rose-600 tabular-nums">
                              {tx.type === 'expense' ? formatCurrency(tx.amount) : '—'}
                            </td>
                            <td
                              className={`py-3.5 px-5 text-right font-bold tabular-nums ${
                                tx.runningBalance >= 0 ? 'text-stone-800' : 'text-rose-600'
                              }`}
                            >
                              {formatCurrency(tx.runningBalance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'person' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 bg-white rounded-3xl border border-stone-200/70 shadow-xs p-5 h-fit">
                  <h2 className="font-bold text-stone-800 mb-3">People ({peopleDirectory.length})</h2>
                  <input
                    type="text"
                    value={personSearch}
                    onChange={(e) => setPersonSearch(e.target.value)}
                    placeholder="Find a person..."
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm mb-3 focus:outline-none focus:border-teal-600"
                  />
                  <div className="space-y-1.5 max-h-[460px] overflow-y-auto">
                    {peopleDirectory.map((p) => {
                      const bal = p.received - p.sent;
                      const isSelected = p.name === selectedPerson;
                      return (
                        <button
                          key={p.name}
                          onClick={() => setSelectedPerson(p.name)}
                          className={`w-full text-left px-4 py-3 rounded-2xl transition-all flex items-center justify-between cursor-pointer ${
                            isSelected ? 'bg-teal-50 border border-teal-200' : 'hover:bg-stone-50 border border-transparent'
                          }`}
                        >
                          <div>
                            <p className="font-semibold text-sm text-stone-900">{p.name}</p>
                            <p className="text-xs text-stone-400">{p.count} entries</p>
                          </div>
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              bal === 0 ? 'text-stone-400' : bal > 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {bal === 0 ? 'Settled' : formatCurrency(bal)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-8 space-y-6">
                  <div className="bg-white rounded-3xl border border-stone-200/70 shadow-xs p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                      <div>
                        <h2 className="text-xl font-bold text-stone-900">{selectedPerson} — Account Summary</h2>
                        <p className="text-xs text-stone-400 mt-0.5">
                          {personStatement.balance === 0
                            ? 'All settled up'
                            : personStatement.balance > 0
                            ? 'Net received from them'
                            : 'Net sent to them'}
                        </p>
                      </div>
                      <button
                        onClick={exportPersonPdf}
                        className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Download PDF
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="rounded-2xl bg-stone-50 p-4">
                        <p className="text-xs font-semibold text-stone-400">Total Received</p>
                        <p className="text-xl font-bold text-emerald-600 mt-1 tabular-nums">
                          {formatCurrency(personStatement.recTotal)}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-stone-50 p-4">
                        <p className="text-xs font-semibold text-stone-400">Total Sent</p>
                        <p className="text-xl font-bold text-rose-600 mt-1 tabular-nums">
                          {formatCurrency(personStatement.sentTotal)}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-teal-50/70 border border-teal-100 p-4">
                        <p className="text-xs font-semibold text-teal-700">Balance</p>
                        <p className="text-2xl font-bold text-stone-900 mt-1 tabular-nums">
                          {formatCurrency(personStatement.balance)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-3xl border border-stone-200/70 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-stone-100 text-xs font-semibold uppercase tracking-wider text-stone-400 bg-stone-50/50">
                            <th className="py-3.5 px-5">Date</th>
                            <th className="py-3.5 px-5">Description</th>
                            <th className="py-3.5 px-5 text-right">Received</th>
                            <th className="py-3.5 px-5 text-right">Sent</th>
                            <th className="py-3.5 px-5 text-right">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100 text-sm">
                          {personStatement.rows.map((tx) => (
                            <tr key={tx._id} className="hover:bg-stone-50/70">
                              <td className="py-3.5 px-5 text-stone-500 whitespace-nowrap">{formatDate(tx.date)}</td>
                              <td className="py-3.5 px-5 text-stone-700">{tx.description}</td>
                              <td className="py-3.5 px-5 text-right font-semibold text-emerald-600 tabular-nums">
                                {tx.type === 'income' ? formatCurrency(tx.amount) : '—'}
                              </td>
                              <td className="py-3.5 px-5 text-right font-semibold text-rose-600 tabular-nums">
                                {tx.type === 'expense' ? formatCurrency(tx.amount) : '—'}
                              </td>
                              <td className="py-3.5 px-5 text-right font-bold text-stone-800 tabular-nums">
                                {formatCurrency(tx.personRunning)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {editingTx && (
        <div className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdate}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl border border-stone-200 space-y-4"
          >
            <h3 className="text-lg font-bold text-stone-900">Edit Entry</h3>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">Date</label>
              <input
                type="date"
                required
                value={editingTx.date}
                onChange={(e) => setEditingTx({ ...editingTx, date: e.target.value })}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">Person</label>
              <input
                type="text"
                value={editingTx.person}
                onChange={(e) => setEditingTx({ ...editingTx, person: e.target.value })}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">Description</label>
              <input
                type="text"
                required
                value={editingTx.description}
                onChange={(e) => setEditingTx({ ...editingTx, description: e.target.value })}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">Amount (₹)</label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={editingTx.amount}
                onChange={(e) => setEditingTx({ ...editingTx, amount: e.target.value })}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-stone-900 text-white text-sm font-medium px-4 py-3 rounded-2xl shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
