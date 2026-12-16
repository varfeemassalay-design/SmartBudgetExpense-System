import { db } from './firebase.config.js';
import {
    collection,
    getDocs
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

window.loadAdminDashboard = async () => {
    const usersSnapshot = await getDocs(collection(db, 'users'));
    const budgetsSnapshot = await getDocs(collection(db, 'budgets'));
    const transactionsSnapshot = await getDocs(collection(db, 'transactions'));
    const activityList = document.getElementById('activityList');

    document.getElementById('userCount').textContent = usersSnapshot.size;
    document.getElementById('budgetCount').textContent = budgetsSnapshot.size;
    document.getElementById('transactionCount').textContent = transactionsSnapshot.size;

    activityList.innerHTML = '';
    const entries = [];

    budgetsSnapshot.forEach((docItem) => {
        entries.push({ type: 'Budget', title: docItem.data().title, date: docItem.data().createdAt?.toDate?.() || new Date() });
    });
    transactionsSnapshot.forEach((docItem) => {
        entries.push({ type: 'Transaction', title: docItem.data().title, date: docItem.data().createdAt?.toDate?.() || new Date() });
    });

    if (entries.length === 0) {
        activityList.innerHTML = '<p class="placeholder">No recent activity available.</p>';
        return;
    }

    entries.sort((a, b) => b.date - a.date).slice(0, 6).forEach((item) => {
        const row = document.createElement('div');
        row.className = 'admin-row';
        const type = document.createElement('span');
        type.textContent = item.type;
        const title = document.createElement('span');
        title.textContent = item.title;
        const date = document.createElement('span');
        date.textContent = item.date.toLocaleDateString();
        row.append(type, title, date);
        activityList.appendChild(row);
    });
};

window.loadAdminHistory = async () => {
    const historyList = document.getElementById('historyList');
    const [activitySnapshot, usersSnapshot, budgetsSnapshot, transactionsSnapshot, adminsSnapshot] = await Promise.all([
        getDocs(collection(db, 'activity')),
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'budgets')),
        getDocs(collection(db, 'transactions')),
        getDocs(collection(db, 'admins'))
    ]);
    const entries = activitySnapshot.docs.map((docItem) => ({ id: docItem.id, ...docItem.data() }));
    const recordedCreations = new Set(entries
        .filter((entry) => entry.action === 'created')
        .map((entry) => `${entry.entityType}:${entry.entityId}`));
    const addExistingRecords = (snapshot, entityType, titleFor) => {
        snapshot.forEach((docItem) => {
            if (recordedCreations.has(`${entityType}:${docItem.id}`)) return;
            const data = docItem.data();
            entries.push({
                userId: data.userId || docItem.id,
                action: 'existing',
                entityType,
                title: titleFor(data),
                createdAt: data.createdAt || data.updatedAt
            });
        });
    };
    addExistingRecords(usersSnapshot, 'user', (data) => data.fullName || data.email || 'Unknown user');
    addExistingRecords(adminsSnapshot, 'admin', (data) => data.email || 'Administrator');
    addExistingRecords(budgetsSnapshot, 'budget', (data) => data.title || 'Untitled budget');
    addExistingRecords(transactionsSnapshot, 'transaction', (data) => data.title || 'Untitled transaction');
    const timestamp = (value) => value?.toDate?.() || (value ? new Date(value) : null);
    entries.sort((a, b) => (timestamp(b.createdAt)?.getTime() || 0) - (timestamp(a.createdAt)?.getTime() || 0));

    historyList.replaceChildren();
    if (entries.length === 0) {
        historyList.innerHTML = '<p class="placeholder">No recorded activity yet.</p>';
        return;
    }

    entries.forEach((entry) => {
        const row = document.createElement('div');
        row.className = 'admin-row history-row';
        const date = document.createElement('span');
        date.textContent = timestamp(entry.createdAt)?.toLocaleString() || 'Date unavailable';
        const actor = document.createElement('span');
        actor.textContent = `User ${String(entry.userId || '').slice(0, 10)}`;
        actor.title = entry.userId || '';
        const action = document.createElement('span');
        action.textContent = entry.action === 'existing'
            ? `Existing ${entry.entityType || 'record'}`
            : `${entry.action || 'changed'} ${entry.entityType || 'record'}`;
        const title = document.createElement('span');
        title.textContent = entry.title || 'Untitled record';
        row.append(date, actor, action, title);
        historyList.appendChild(row);
    });
};

window.loadAdminReports = async () => {
    const transactionsSnapshot = await getDocs(collection(db, 'transactions'));
    const budgetsSnapshot = await getDocs(collection(db, 'budgets'));

    let income = 0;
    let expenses = 0;
    transactionsSnapshot.forEach((docItem) => {
        const data = docItem.data();
        if (data.type === 'income') {
            income += Number(data.amount || 0);
        } else {
            expenses += Number(data.amount || 0);
        }
    });

    document.getElementById('adminIncome').textContent = `$${income.toFixed(2)}`;
    document.getElementById('adminExpenses').textContent = `$${expenses.toFixed(2)}`;
    document.getElementById('adminBudgets').textContent = budgetsSnapshot.size;

    const chartCanvas = document.getElementById('adminProgressChart');
    if (chartCanvas && window.Chart) {
        const months = [];
        const totals = new Map();
        const now = new Date();
        for (let offset = 5; offset >= 0; offset -= 1) {
            const month = new Date(now.getFullYear(), now.getMonth() - offset, 1);
            const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
            months.push({ key, label: month.toLocaleDateString(undefined, { month: 'short' }) });
            totals.set(key, { income: 0, expenses: 0 });
        }
        transactionsSnapshot.forEach((docItem) => {
            const data = docItem.data();
            const date = data.transactionDate
                ? data.transactionDate.slice(0, 7)
                : data.createdAt?.toDate?.()?.toISOString().slice(0, 7);
            const monthTotals = totals.get(date);
            if (!monthTotals) return;
            monthTotals[data.type === 'income' ? 'income' : 'expenses'] += Number(data.amount || 0);
        });
        window.adminProgressChart?.destroy();
        window.adminProgressChart = new window.Chart(chartCanvas, {
            type: 'bar',
            data: {
                labels: months.map((month) => month.label),
                datasets: [
                    { label: 'Income', data: months.map((month) => totals.get(month.key).income), backgroundColor: '#15803d' },
                    { label: 'Expenses', data: months.map((month) => totals.get(month.key).expenses), backgroundColor: '#dc2626' }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } }
        });
    }

    const reportDetails = document.getElementById('adminReportDetails');
    reportDetails.innerHTML = `<div class="admin-row"><span>Total users</span><span>${(await getDocs(collection(db, 'users'))).size}</span><span>Updated</span></div>`;
};

window.loadUserList = async () => {
    const usersSnapshot = await getDocs(collection(db, 'users'));
    const userList = document.getElementById('userList');
    userList.innerHTML = '';

    if (usersSnapshot.empty) {
        userList.innerHTML = '<p class="placeholder">No users found.</p>';
        return;
    }

    usersSnapshot.forEach((docItem) => {
        const user = docItem.data();
        const row = document.createElement('div');
        row.className = 'admin-row';
        const name = document.createElement('span');
        name.textContent = user.fullName || 'Unknown';
        const email = document.createElement('span');
        email.textContent = user.email || '--';
        const created = document.createElement('span');
        created.textContent = user.createdAt?.toDate?.()?.toLocaleDateString() || '--';
        row.append(name, email, created);
        userList.appendChild(row);
    });
};

window.addEventListener('load', () => {
    if (document.getElementById('activityList')) {
        loadAdminDashboard().catch((error) => {
            console.error('Could not load admin dashboard:', error);
            document.getElementById('activityList').textContent =
                'Unable to load dashboard data. Check Firestore permissions.';
        });
    }
    if (document.getElementById('adminReportDetails')) {
        loadAdminReports().catch((error) => {
            console.error('Could not load admin reports:', error);
            document.getElementById('adminReportDetails').textContent =
                'Unable to load report data. Check Firestore permissions.';
        });
    }
    if (document.getElementById('userList')) {
        loadUserList().catch((error) => {
            console.error('Could not load user list:', error);
            document.getElementById('userList').textContent =
                'Unable to load users. Check Firestore permissions.';
        });
    }
    if (document.getElementById('historyList')) {
        loadAdminHistory().catch((error) => {
            console.error('Could not load system history:', error);
            const errorElement = document.getElementById('historyError');
            if (errorElement) {
                errorElement.textContent = 'Unable to load activity history. Confirm the Firestore rules are deployed.';
                errorElement.hidden = false;
            }
        });
    }
});
