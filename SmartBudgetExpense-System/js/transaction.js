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
import { updateSummary } from './reports.js';
import { formatMoney } from './settings.js';
import { addActivityToBatch } from './activity.js';
import { getBudgetAlerts } from './budget.js';

let editingTransactionId = null;

async function showTransactionNotice(message, userId) {
    const notice = document.getElementById('transactionNotice');
    if (!notice) return;
    try {
        const warnings = await getBudgetAlerts(userId);
        notice.textContent = [message, ...warnings].join(' ');
        notice.classList.toggle('transaction-notice-warning', warnings.length > 0);
    } catch (error) {
        console.error('Could not check budget thresholds:', error);
        notice.textContent = message;
    }
    notice.hidden = false;
}

document.getElementById('transactionSubmitBtn')?.addEventListener('click', (event) => {
    window.addTransaction(event);
});

function resetTransactionForm() {
    editingTransactionId = null;
    document.getElementById('transactionTitle').value = '';
    document.getElementById('transactionAmount').value = '';
    document.getElementById('transactionCategory').value = '';
    document.getElementById('transactionType').value = 'expense';
    document.getElementById('transactionDate').value = todayString();
    document.getElementById('transactionFormHeading').textContent = 'Add a transaction';
    document.getElementById('transactionSubmitBtn').textContent = 'Add Transaction';
    const cancelButton = document.getElementById('transactionCancelBtn');
    if (cancelButton) cancelButton.hidden = true;
}

document.getElementById('transactionCancelBtn')?.addEventListener('click', resetTransactionForm);

function todayString() {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

const transactionDateInput = document.getElementById('transactionDate');
if (transactionDateInput && !transactionDateInput.value) {
    transactionDateInput.value = todayString();
}

window.addTransaction = async (event) => {
    event?.preventDefault();

    const title = document.getElementById('transactionTitle').value.trim();
    const amount = Number(document.getElementById('transactionAmount').value);
    const category = document.getElementById('transactionCategory').value.trim();
    const type = document.getElementById('transactionType').value;
    const transactionDate = document.getElementById('transactionDate')?.value || todayString();
    const user = auth.currentUser;

    if (!user) {
        alert('You must be logged in.');
        return;
    }

    if (!title || !category || !amount || amount <= 0 || !transactionDate) {
        alert('Please complete the transaction form correctly.');
        return;
    }

    try {
        const data = {
            title,
            amount,
            category,
            type,
            transactionDate
        };
        const batch = writeBatch(db);
        let activity;
        if (editingTransactionId) {
            batch.update(doc(db, 'transactions', editingTransactionId), data);
            activity = { action: 'updated', entityId: editingTransactionId };
        } else {
            const transactionRef = doc(collection(db, 'transactions'));
            batch.set(transactionRef, {
                ...data,
                userId: user.uid,
                createdAt: serverTimestamp()
            });
            activity = { action: 'created', entityId: transactionRef.id };
        }
        addActivityToBatch(batch, user.uid, {
            ...activity,
            entityType: 'transaction',
            title
        });
        await batch.commit();
        await showTransactionNotice(`Transaction ${activity.action}.`, user.uid);
        resetTransactionForm();
        await loadTransactions(user.uid);
        await updateSummary(user.uid);
    } catch (error) {
        alert(error.message);
    }
};

export async function loadTransactions(userId) {
    const list = document.getElementById('transactionList');
    list.innerHTML = '';

    const transactionsQuery = query(
        collection(db, 'transactions'),
        where('userId', '==', userId)
    );

    const snapshot = await getDocs(transactionsQuery);

    if (snapshot.empty) {
        list.innerHTML = '<p class="placeholder">No transactions recorded yet.</p>';
        return;
    }

    const transactions = snapshot.docs
        .map((docItem) => ({ id: docItem.id, ...docItem.data() }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));

    transactions.forEach((transaction) => {
        const transactionAmount = Number(transaction.amount || 0);
        const amountText = transaction.type === 'expense'
            ? `- ${formatMoney(transactionAmount, userId)}`
            : formatMoney(transactionAmount, userId);
        const row = document.createElement('div');
        row.className = 'list-row';
        const title = document.createElement('span');
        title.textContent = transaction.title;
        const category = document.createElement('small');
        category.textContent = transaction.category;
        category.className = 'category-pill';
        title.appendChild(category);
        const amount = document.createElement('span');
        amount.className = transaction.type === 'expense' ? 'amount-expense' : 'amount-income';
        amount.textContent = amountText;
        const date = document.createElement('span');
        date.textContent = transaction.transactionDate
            ? new Date(`${transaction.transactionDate}T00:00:00`).toLocaleDateString()
            : (transaction.createdAt?.toDate?.()?.toLocaleDateString() || 'Just now');
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'edit-button';
        edit.textContent = 'Edit';
        edit.setAttribute('aria-label', `Edit transaction ${transaction.title}`);
        edit.addEventListener('click', () => {
            editingTransactionId = transaction.id;
            document.getElementById('transactionTitle').value = transaction.title || '';
            document.getElementById('transactionAmount').value = transaction.amount || '';
            document.getElementById('transactionCategory').value = transaction.category || '';
            document.getElementById('transactionType').value = transaction.type || 'expense';
            document.getElementById('transactionDate').value =
                transaction.transactionDate || todayString();
            document.getElementById('transactionFormHeading').textContent = 'Edit transaction';
            document.getElementById('transactionSubmitBtn').textContent = 'Save Changes';
            document.getElementById('transactionCancelBtn').hidden = false;
            document.getElementById('transactionTitle').focus();
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'delete-button';
        remove.textContent = 'Delete';
        remove.setAttribute('aria-label', `Delete transaction ${transaction.title}`);
        remove.addEventListener('click', async () => {
            if (!confirm(`Delete the "${transaction.title}" transaction?`)) return;
            try {
                const batch = writeBatch(db);
                batch.delete(doc(db, 'transactions', transaction.id));
                addActivityToBatch(batch, userId, {
                    action: 'deleted',
                    entityType: 'transaction',
                    entityId: transaction.id,
                    title: transaction.title
                });
                await batch.commit();
                await showTransactionNotice('Transaction deleted.', userId);
                await loadTransactions(userId);
                await updateSummary(userId);
            } catch (error) {
                alert(error.message);
            }
        });
        row.append(title, amount, date, edit, remove);
        list.appendChild(row);
    });
}
