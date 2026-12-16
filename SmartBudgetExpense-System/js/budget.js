import { db } from './firebase.config.js';
import {
    collection,
    query,
    where,
    getDocs,
    doc,
    writeBatch,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { auth } from './firebase.config.js';
import { formatMoney } from './settings.js';
import { addActivityToBatch } from './activity.js';

let editingBudgetId = null;

function dateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function transactionDateString(transaction) {
    if (transaction.transactionDate) return transaction.transactionDate;
    const createdAt = transaction.createdAt?.toDate?.();
    return createdAt ? dateString(createdAt) : '';
}

function budgetRange(budget, today = new Date()) {
    if (budget.startDate && budget.endDate) {
        return { start: budget.startDate, end: budget.endDate };
    }

    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const end = new Date(start);
    switch (budget.period || 'monthly') {
        case 'weekly':
            start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
            end.setTime(start.getTime());
            end.setDate(end.getDate() + 6);
            break;
        case 'yearly':
            start.setMonth(0, 1);
            end.setFullYear(start.getFullYear(), 11, 31);
            break;
        case 'custom':
            return { start: '', end: '' };
        default:
            start.setDate(1);
            end.setMonth(start.getMonth() + 1, 0);
    }
    return { start: dateString(start), end: dateString(end) };
}

function budgetSpent(budget, transactions) {
    const range = budgetRange(budget);
    return transactions
        .filter((item) => item.type === 'expense')
        .filter((item) => !budget.category || item.category?.toLowerCase() === budget.category.toLowerCase())
        .filter((item) => {
            const transactionDate = transactionDateString(item);
            if (!transactionDate) return false;
            if (range.start && transactionDate < range.start) return false;
            if (range.end && transactionDate > range.end) return false;
            return Boolean(range.start && range.end);
        })
        .reduce((total, item) => total + Number(item.amount || 0), 0);
}

export async function getBudgetAlerts(userId) {
    const [budgetSnapshot, transactionSnapshot] = await Promise.all([
        getDocs(query(collection(db, 'budgets'), where('userId', '==', userId))),
        getDocs(query(collection(db, 'transactions'), where('userId', '==', userId)))
    ]);
    const transactions = transactionSnapshot.docs.map((item) => item.data());

    return budgetSnapshot.docs.flatMap((item) => {
        const budget = item.data();
        const percent = budgetSpent(budget, transactions) / Number(budget.amount || 1) * 100;
        if (percent >= 100) return [`${budget.title}: budget limit exceeded.`];
        if (percent >= 80) return [`${budget.title}: ${Math.round(percent)}% of its limit used.`];
        return [];
    });
}

document.getElementById('budgetSubmitBtn')?.addEventListener('click', (event) => {
    window.addBudget(event);
});

function resetBudgetForm() {
    editingBudgetId = null;
    document.getElementById('budgetTitle').value = '';
    document.getElementById('budgetAmount').value = '';
    document.getElementById('budgetCategory').value = '';
    document.getElementById('budgetPeriod').value = 'monthly';
    document.getElementById('budgetStartDate').value = '';
    document.getElementById('budgetEndDate').value = '';
    document.getElementById('budgetFormHeading').textContent = 'Create a budget';
    document.getElementById('budgetSubmitBtn').textContent = 'Add Budget';
    const cancelButton = document.getElementById('budgetCancelBtn');
    if (cancelButton) cancelButton.hidden = true;
}

document.getElementById('budgetCancelBtn')?.addEventListener('click', resetBudgetForm);

window.addBudget = async (event) => {
    event?.preventDefault();

    const title = document.getElementById('budgetTitle').value.trim();
    const amount = Number(document.getElementById('budgetAmount').value);
    const category = document.getElementById('budgetCategory')?.value.trim() || '';
    const period = document.getElementById('budgetPeriod')?.value || 'monthly';
    const startDate = document.getElementById('budgetStartDate')?.value || '';
    const endDate = document.getElementById('budgetEndDate')?.value || '';
    const user = auth.currentUser;

    if (!user) {
        alert('You must be logged in.');
        return;
    }

    if (!title || !amount || amount <= 0) {
        alert('Please enter a valid budget name and amount.');
        return;
    }
    if (Boolean(startDate) !== Boolean(endDate)) {
        alert('Enter both budget dates, or leave both blank.');
        return;
    }
    if (period === 'custom' && (!startDate || !endDate)) {
        alert('Custom budgets need both a start date and an end date.');
        return;
    }
    if (startDate && endDate && endDate < startDate) {
        alert('The budget end date must be after the start date.');
        return;
    }

    try {
        const data = {
            title,
            amount,
            category,
            period,
            startDate,
            endDate
        };
        const batch = writeBatch(db);
        let activity;
        if (editingBudgetId) {
            batch.update(doc(db, 'budgets', editingBudgetId), data);
            activity = { action: 'updated', entityId: editingBudgetId };
        } else {
            const budgetRef = doc(collection(db, 'budgets'));
            batch.set(budgetRef, {
                ...data,
                userId: user.uid,
                createdAt: serverTimestamp()
            });
            activity = { action: 'created', entityId: budgetRef.id };
        }
        addActivityToBatch(batch, user.uid, {
            ...activity,
            entityType: 'budget',
            title
        });
        await batch.commit();
        resetBudgetForm();
        await loadBudgets(user.uid);
    } catch (error) {
        alert(error.message);
    }
};

export async function loadBudgets(userId) {
    const list = document.getElementById('budgetList');
    list.innerHTML = '';

    const budgetsQuery = query(
        collection(db, 'budgets'),
        where('userId', '==', userId)
    );

    const snapshot = await getDocs(budgetsQuery);

    if (snapshot.empty) {
        list.innerHTML = '<p class="placeholder">No budgets created yet.</p>';
        return;
    }

    const budgets = snapshot.docs
        .map((docItem) => ({ id: docItem.id, ...docItem.data() }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));

    const transactionSnapshot = await getDocs(query(
        collection(db, 'transactions'),
        where('userId', '==', userId)
    ));
    const transactions = transactionSnapshot.docs.map((docItem) => docItem.data());

    budgets.forEach((budget) => {
        const row = document.createElement('div');
        row.className = 'list-row budget-list-row';
        const title = document.createElement('span');
        title.textContent = budget.title;
        if (budget.category) {
            const category = document.createElement('small');
            category.className = 'category-pill';
            category.textContent = budget.category;
            title.appendChild(category);
        }
        const amount = document.createElement('span');
        const range = budgetRange(budget);
        const spent = budgetSpent(budget, transactions);
        const remaining = Number(budget.amount || 0) - spent;
        const progress = Math.min((spent / Number(budget.amount || 1)) * 100, 100);
        const alertLevel = progress >= 100 ? 'exceeded' : progress >= 80 ? 'approaching' : '';
        amount.textContent = `${formatMoney(remaining, userId)} remaining`;
        amount.className = remaining >= 0 ? 'amount-income' : 'amount-expense';
        const progressTrack = document.createElement('div');
        progressTrack.className = `budget-progress${alertLevel ? ` budget-progress-${alertLevel}` : ''}`;
        progressTrack.setAttribute('role', 'progressbar');
        progressTrack.setAttribute('aria-label', `${budget.title} budget used`);
        progressTrack.setAttribute('aria-valuemin', '0');
        progressTrack.setAttribute('aria-valuemax', '100');
        progressTrack.setAttribute('aria-valuenow', String(Math.round(progress)));
        const progressFill = document.createElement('span');
        progressFill.style.width = `${progress}%`;
        progressTrack.appendChild(progressFill);
        const status = document.createElement('small');
        status.className = `budget-status${alertLevel ? ` budget-status-${alertLevel}` : ''}`;
        status.textContent = alertLevel === 'exceeded'
            ? `Limit exceeded by ${formatMoney(Math.abs(remaining), userId)}`
            : alertLevel === 'approaching'
                ? `${Math.round(progress)}% used · approaching limit`
                : `${Math.round(progress)}% used`;
        const date = document.createElement('span');
        const period = budget.period || 'monthly';
        date.textContent = range.start && range.end
            ? `${period[0].toUpperCase()}${period.slice(1)} · ${range.start} to ${range.end}`
            : `${period[0].toUpperCase()}${period.slice(1)} budget`;
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'edit-button';
        edit.textContent = 'Edit';
        edit.setAttribute('aria-label', `Edit budget ${budget.title}`);
        edit.addEventListener('click', () => {
            editingBudgetId = budget.id;
            document.getElementById('budgetTitle').value = budget.title || '';
            document.getElementById('budgetAmount').value = budget.amount || '';
            document.getElementById('budgetCategory').value = budget.category || '';
            document.getElementById('budgetPeriod').value = budget.period || 'monthly';
            document.getElementById('budgetStartDate').value = budget.startDate || '';
            document.getElementById('budgetEndDate').value = budget.endDate || '';
            document.getElementById('budgetFormHeading').textContent = 'Edit budget';
            document.getElementById('budgetSubmitBtn').textContent = 'Save Changes';
            document.getElementById('budgetCancelBtn').hidden = false;
            document.getElementById('budgetTitle').focus();
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'delete-button';
        remove.textContent = 'Delete';
        remove.setAttribute('aria-label', `Delete budget ${budget.title}`);
        remove.addEventListener('click', async () => {
            if (!confirm(`Delete the "${budget.title}" budget?`)) return;
            try {
                const batch = writeBatch(db);
                batch.delete(doc(db, 'budgets', budget.id));
                addActivityToBatch(batch, userId, {
                    action: 'deleted',
                    entityType: 'budget',
                    entityId: budget.id,
                    title: budget.title
                });
                await batch.commit();
                await loadBudgets(userId);
            } catch (error) {
                alert(error.message);
            }
        });
        row.append(title, amount, progressTrack, status, date, edit, remove);
        list.appendChild(row);
    });
}
