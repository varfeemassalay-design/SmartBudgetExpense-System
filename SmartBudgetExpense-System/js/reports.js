import { db } from './firebase.config.js';
import {
    collection,
    query,
    where,
    getDocs
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { formatMoney } from './settings.js';

function dateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function transactionDate(data) {
    if (data.transactionDate) return data.transactionDate;
    const createdAt = data.createdAt?.toDate?.();
    return createdAt ? dateString(createdAt) : '';
}

function isWithinRange(date, startDate, endDate) {
    if (!date) return !startDate && !endDate;
    return (!startDate || date >= startDate) && (!endDate || date <= endDate);
}

export async function updateSummary(userId) {
    const incomeValue = document.getElementById('incomeValue');
    const expenseValue = document.getElementById('expenseValue');
    const balanceValue = document.getElementById('balanceValue');

    const transactionQuery = query(collection(db, 'transactions'), where('userId', '==', userId));
    const snapshot = await getDocs(transactionQuery);

    let income = 0;
    let expense = 0;

    const startDate = document.getElementById('reportStartDate')?.value || '';
    const endDate = document.getElementById('reportEndDate')?.value || '';
    const transactions = [];

    snapshot.forEach((docItem) => {
        const data = docItem.data();
        const date = transactionDate(data);
        if (!isWithinRange(date, startDate, endDate)) return;
        transactions.push({ data, date });
        if (data.type === 'income') {
            income += Number(data.amount || 0);
        } else {
            expense += Number(data.amount || 0);
        }
    });

    updateFinancialChart(transactions, userId);

    if (incomeValue) incomeValue.textContent = formatMoney(income, userId);
    if (expenseValue) expenseValue.textContent = formatMoney(expense, userId);
    if (balanceValue) balanceValue.textContent = formatMoney(income - expense, userId);

    const savingsRate = income > 0 ? ((income - expense) / income) * 100 : 0;
    const reportSummary = document.getElementById('reportSummary');
    if (reportSummary) {
        const summaryItems = [
            ['Total income', formatMoney(income, userId)],
            ['Total expenses', formatMoney(expense, userId)],
            ['Net balance', formatMoney(income - expense, userId)],
            ['Savings rate', `${savingsRate.toFixed(1)}%`],
            ['Transactions', String(transactions.length)]
        ];
        reportSummary.replaceChildren();
        summaryItems.forEach(([label, value]) => {
            const item = document.createElement('div');
            const itemLabel = document.createElement('span');
            itemLabel.textContent = label;
            const itemValue = document.createElement('strong');
            itemValue.textContent = value;
            item.append(itemLabel, itemValue);
            reportSummary.appendChild(item);
        });
    }

    transactions.sort((a, b) => b.date.localeCompare(a.date));
    const tableBody = document.getElementById('reportTransactionRows');
    if (tableBody) {
        tableBody.replaceChildren();
        if (transactions.length === 0) {
            const row = document.createElement('tr');
            const cell = document.createElement('td');
            cell.colSpan = 5;
            cell.className = 'placeholder';
            cell.textContent = 'No transactions found for this date range.';
            row.appendChild(cell);
            tableBody.appendChild(row);
        } else {
            transactions.forEach(({ data, date }) => {
                const row = document.createElement('tr');
                const dateCell = document.createElement('td');
                dateCell.textContent = date
                    ? new Date(`${date}T00:00:00`).toLocaleDateString()
                    : 'Date unavailable';
                const titleCell = document.createElement('td');
                titleCell.textContent = data.title || 'Untitled transaction';
                const categoryCell = document.createElement('td');
                categoryCell.textContent = data.category || 'Uncategorized';
                const typeCell = document.createElement('td');
                typeCell.textContent = data.type === 'income' ? 'Income' : 'Expense';
                const amountCell = document.createElement('td');
                amountCell.className = `numeric-cell ${data.type === 'income' ? 'amount-income' : 'amount-expense'}`;
                const amount = formatMoney(Number(data.amount || 0), userId);
                amountCell.textContent = data.type === 'income' ? amount : `- ${amount}`;
                row.append(dateCell, titleCell, categoryCell, typeCell, amountCell);
                tableBody.appendChild(row);
            });
        }
    }

    const periodLabel = document.getElementById('reportPeriodLabel');
    if (periodLabel) {
        periodLabel.textContent = startDate && endDate
            ? `${startDate} to ${endDate}`
            : startDate
                ? `From ${startDate}`
                : endDate
                    ? `Through ${endDate}`
                    : 'All transactions';
    }
    const generatedAt = document.getElementById('reportGeneratedAt');
    if (generatedAt) generatedAt.textContent = `Generated ${new Date().toLocaleString()}`;
}

function updateFinancialChart(transactions, userId) {
    const canvas = document.getElementById('financialProgressChart');
    if (!canvas || !window.Chart) return;

    const months = [];
    const monthTotals = new Map();
    const currentMonth = new Date();
    for (let offset = 5; offset >= 0; offset -= 1) {
        const month = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - offset, 1);
        const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
        months.push({
            key,
            label: month.toLocaleDateString(undefined, { month: 'short' })
        });
        monthTotals.set(key, { income: 0, expense: 0 });
    }

    transactions.forEach(({ data, date }) => {
        const totals = monthTotals.get(date.slice(0, 7));
        if (!totals) return;
        totals[data.type === 'income' ? 'income' : 'expense'] += Number(data.amount || 0);
    });

    window.financialProgressChart?.destroy();
    window.financialProgressChart = new window.Chart(canvas, {
        type: 'bar',
        data: {
            labels: months.map((month) => month.label),
            datasets: [
                {
                    label: 'Income',
                    data: months.map((month) => monthTotals.get(month.key).income),
                    backgroundColor: '#15803d',
                    borderRadius: 3
                },
                {
                    label: 'Expenses',
                    data: months.map((month) => monthTotals.get(month.key).expense),
                    backgroundColor: '#dc2626',
                    borderRadius: 3
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { callback: (value) => formatMoney(value, userId) }
                }
            }
        }
    });
}

function csvCell(value) {
    const text = String(value ?? '');
    return `"${text.replace(/"/g, '""')}"`;
}

export async function exportTransactions(userId) {
    const snapshot = await getDocs(query(
        collection(db, 'transactions'),
        where('userId', '==', userId)
    ));
    const startDate = document.getElementById('reportStartDate')?.value || '';
    const endDate = document.getElementById('reportEndDate')?.value || '';
    const rows = [['Date', 'Title', 'Category', 'Type', 'Amount']];

    snapshot.forEach((docItem) => {
        const data = docItem.data();
        const date = transactionDate(data);
        if (!isWithinRange(date, startDate, endDate)) return;
        rows.push([
            date,
            data.title || '',
            data.category || '',
            data.type || '',
            Number(data.amount || 0).toFixed(2)
        ]);
    });

    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `smart-budget-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

window.exportTransactions = exportTransactions;
