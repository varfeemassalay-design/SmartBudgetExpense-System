import { auth } from './firebase.config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { loadBudgets } from './budget.js';
import { loadTransactions } from './transaction.js';
import { exportTransactions, updateSummary } from './reports.js';

async function refreshVisibleData(userId) {
    const tasks = [];
    if (document.getElementById('budgetList')) tasks.push(loadBudgets(userId));
    if (document.getElementById('transactionList')) tasks.push(loadTransactions(userId));
    if (
        document.getElementById('incomeValue')
        || document.getElementById('expenseValue')
        || document.getElementById('balanceValue')
        || document.getElementById('reportSummary')
    ) {
        tasks.push(updateSummary(userId));
    }
    await Promise.all(tasks);
}

window.initDashboard = () => {
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.href = 'index.html';
            return;
        }

        const displayName = user.displayName || user.email || 'Budget user';
        const welcomeEl = document.getElementById('welcomeText');
        if (welcomeEl) welcomeEl.textContent = `Hello, ${displayName}`;
        try {
            await refreshVisibleData(user.uid);
        } catch (error) {
            console.error('Firestore access failed:', error);
            const permissionsDenied = error?.code === 'permission-denied';
            const message = permissionsDenied
                ? 'Firestore access failed: missing or insufficient permissions. Deploy firestore.rules to this Firebase project, then refresh.'
                : 'Unable to load your financial data. Please check your connection and try again.';

            document.querySelectorAll('#budgetList, #transactionList').forEach((list) => {
                list.textContent = message;
            });
            const reportSummary = document.getElementById('reportSummary');
            if (reportSummary) reportSummary.textContent = message;
            const pageError = document.getElementById('pageError');
            if (pageError) {
                pageError.textContent = message;
                pageError.hidden = false;
            }
        }
    });
};

window.addEventListener('smartbudget:preferences-updated', () => {
    const user = auth.currentUser;
    if (!user) return;
    refreshVisibleData(user.uid).catch((error) => console.error('Could not refresh preference values:', error));
});

document.getElementById('applyReportFilterBtn')?.addEventListener('click', () => {
    const user = auth.currentUser;
    if (!user) return;
    const startDate = document.getElementById('reportStartDate')?.value || '';
    const endDate = document.getElementById('reportEndDate')?.value || '';
    if (startDate && endDate && endDate < startDate) {
        alert('The report end date must be after the start date.');
        return;
    }
    updateSummary(user.uid).catch((error) => console.error('Could not filter report:', error));
});

document.getElementById('clearReportFilterBtn')?.addEventListener('click', () => {
    const startDate = document.getElementById('reportStartDate');
    const endDate = document.getElementById('reportEndDate');
    if (startDate) startDate.value = '';
    if (endDate) endDate.value = '';
    const user = auth.currentUser;
    if (user) updateSummary(user.uid).catch((error) => console.error('Could not clear report filter:', error));
});

document.getElementById('exportReportBtn')?.addEventListener('click', () => {
    const user = auth.currentUser;
    if (!user) return;
    exportTransactions(user.uid).catch((error) => {
        console.error('Could not export transactions:', error);
        alert('Transactions could not be exported. Please try again.');
    });
});

document.getElementById('printReportBtn')?.addEventListener('click', async (event) => {
    const user = auth.currentUser;
    if (!user) return;
    const startDate = document.getElementById('reportStartDate')?.value || '';
    const endDate = document.getElementById('reportEndDate')?.value || '';
    if (startDate && endDate && endDate < startDate) {
        alert('The report end date must be after the start date.');
        return;
    }

    const button = event.currentTarget;
    button.disabled = true;
    try {
        await updateSummary(user.uid);
        window.print();
    } catch (error) {
        console.error('Could not prepare PDF report:', error);
        alert('The report could not be prepared. Please try again.');
    } finally {
        button.disabled = false;
    }
});

window.addEventListener('load', initDashboard);
