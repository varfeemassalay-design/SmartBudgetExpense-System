import { auth, db } from './firebase.config.js';
import {
    onAuthStateChanged,
    updateProfile
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { doc, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { addActivityToBatch } from './activity.js';

const defaults = {
    currency: 'USD',
    appearance: 'light',
    compact: false
};
const supportedCurrencies = ['USD', 'EUR', 'GBP', 'LRD'];
const supportedAppearances = ['light', 'dark', 'system'];
const systemColorScheme = window.matchMedia('(prefers-color-scheme: dark)');

function storageKey(uid) {
    return `smartBudgetSettings:${uid}`;
}

export function getSettings(uid) {
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey(uid)) || '{}');
        return {
            currency: supportedCurrencies.includes(saved.currency) ? saved.currency : defaults.currency,
            appearance: supportedAppearances.includes(saved.appearance) ? saved.appearance : defaults.appearance,
            compact: saved.compact === true
        };
    } catch {
        return { ...defaults };
    }
}

export function formatMoney(amount, uid = auth.currentUser?.uid) {
    const settings = getSettings(uid);
    return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: settings.currency || defaults.currency,
        maximumFractionDigits: 2
    }).format(Number(amount) || 0);
}

function applyAppearance(appearance) {
    document.documentElement.dataset.theme = appearance === 'system'
        ? (systemColorScheme.matches ? 'dark' : 'light')
        : appearance;
}

function setStatus(id, message, isError = false) {
    const status = document.getElementById(id);
    if (!status) return;
    status.textContent = message;
    status.className = `settings-status ${isError ? 'error' : 'success'}`;
}

function loadSettings(user) {
    const settings = getSettings(user.uid);
    const currencySetting = document.getElementById('currencySetting');
    const appearanceSetting = document.getElementById('appearanceSetting');
    const compactSetting = document.getElementById('compactSetting');
    const accountEmailSetting = document.getElementById('accountEmailSetting');
    const displayNameSetting = document.getElementById('displayNameSetting');
    if (currencySetting) currencySetting.value = settings.currency;
    if (appearanceSetting) appearanceSetting.value = settings.appearance;
    if (compactSetting) compactSetting.checked = settings.compact;
    if (accountEmailSetting) accountEmailSetting.value = user.email || '';
    if (displayNameSetting) {
        displayNameSetting.value = user.displayName || user.email?.split('@')[0] || '';
    }
    applyAppearance(settings.appearance);
    document.body.classList.toggle('compact-lists', settings.compact);
}

async function saveSettings() {
    const user = auth.currentUser;
    if (!user) {
        setStatus('preferencesStatus', 'Sign in again to save preferences.', true);
        return;
    }

    const settings = {
        currency: document.getElementById('currencySetting').value,
        appearance: document.getElementById('appearanceSetting').value,
        compact: document.getElementById('compactSetting').checked
    };

    const button = document.getElementById('saveSettingsBtn');
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
        localStorage.setItem(storageKey(user.uid), JSON.stringify(settings));
        applyAppearance(settings.appearance);
        document.body.classList.toggle('compact-lists', settings.compact);
        window.dispatchEvent(new CustomEvent('smartbudget:preferences-updated', { detail: settings }));
        setStatus('preferencesStatus', 'Preferences saved on this device.');
    } catch (error) {
        console.error('Could not save preferences:', error);
        setStatus('preferencesStatus', 'Preferences could not be saved in this browser.', true);
    } finally {
        button.disabled = false;
        button.textContent = 'Save preferences';
    }
}

async function saveProfile() {
    const user = auth.currentUser;
    const name = document.getElementById('displayNameSetting').value.trim();

    if (!user) {
        setStatus('profileStatus', 'Sign in again to update your profile.', true);
        return;
    }
    if (!name) {
        setStatus('profileStatus', 'Enter a display name.', true);
        return;
    }

    const button = document.getElementById('saveProfileBtn');
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
        await updateProfile(user, { displayName: name });
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', user.uid), {
            fullName: name,
            email: user.email || '',
            updatedAt: serverTimestamp()
        }, { merge: true });
        addActivityToBatch(batch, user.uid, {
            action: 'updated',
            entityType: 'user',
            entityId: user.uid,
            title: name
        });
        await batch.commit();
        const welcome = document.getElementById('welcomeText');
        if (welcome) welcome.textContent = `Hello, ${name}`;
        setStatus('profileStatus', 'Profile updated successfully.');
    } catch (error) {
        console.error('Profile update failed:', error);
        const message = error?.code === 'permission-denied'
            ? 'Profile name updated, but Firestore rejected the profile record. Deploy the Firestore rules and try again.'
            : 'Profile could not be saved. Check your connection and try again.';
        setStatus('profileStatus', message, true);
    } finally {
        button.disabled = false;
        button.textContent = 'Save profile';
    }
}

onAuthStateChanged(auth, (user) => {
    if (!user) return;
    loadSettings(user);
});

systemColorScheme.addEventListener?.('change', () => {
    if (getSettings(auth.currentUser?.uid).appearance === 'system') {
        applyAppearance('system');
    }
});

document.getElementById('saveSettingsBtn')?.addEventListener('click', saveSettings);
document.getElementById('saveProfileBtn')?.addEventListener('click', saveProfile);
