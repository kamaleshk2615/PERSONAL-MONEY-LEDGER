import axios from 'axios';

const API = axios.create({
  baseURL: '/api/transactions',
});

export const fetchTransactions = () => API.get('/');
export const createTransaction = (data) => API.post('/', data);
export const updateTransaction = (id, data) => API.put(`/${id}`, data);
export const deleteTransaction = (id) => API.delete(`/${id}`);
