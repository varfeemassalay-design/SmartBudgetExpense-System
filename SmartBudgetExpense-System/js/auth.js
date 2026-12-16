import { auth, db } from './firebase.config.js';
import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut as firebaseSignOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import {
    doc,
    getDoc,
    writeBatch,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { addActivityToBatch } from './activity.js';

// Helper: show inline error instead of alert()
function showAuthError(msg) {
    let banner = document.getElementById('authError');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'authError';
        banner.style.cssText = [
            'background:rgba(239,68,68,0.12)',
            'border:1px solid rgba(239,68,68,0.35)',
            'color:#fca5a5',
            'border-radius:12px',
            'padding:12px 16px',
            'margin-bottom:16px',
            'font-size:0.88rem',
            'animation:shake 0.4s ease'
        ].join(';');
        const card = document.querySelector('.auth-card');
        const firstFormGroup = card?.querySelector('.form-group');
        if (firstFormGroup) card.insertBefore(banner, firstFormGroup);
        else if (card) card.prepend(banner);
    }
    banner.textContent = msg;
    banner.style.display = 'block';
}

function hideAuthError() {
    const banner = document.getElementById('authError');
    if (banner) banner.style.display = 'none';
}

function bindPasswordToggles() {
    document.querySelectorAll('[data-password-toggle]').forEach((toggle) => {
        toggle.addEventListener('click', () => {
            const input = document.getElementById(toggle.dataset.passwordToggle);
            if (!input) return;
            const showing = input.type === 'text';
            input.type = showing ? 'password' : 'text';
            toggle.setAttribute('aria-pressed', String(!showing));
            toggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
            toggle.querySelector('span').textContent = showing ? 'Show' : 'Hide';
        });
    });
}

function friendlyError(code) {
    const map = {
        'auth/user-not-found':       'No account found with that email.',
        'auth/wrong-password':       'Incorrect password. Please try again.',
        'auth/invalid-credential':   'Invalid email or password. Please try again.',
        'auth/invalid-email':        'Please enter a valid email address.',
        'auth/email-already-in-use': 'An account with this email already exists.',
        'auth/weak-password':        'Password must be at least 6 characters.',
        'auth/too-many-requests':    'Too many attempts. Please wait a moment and try again.',
        'auth/network-request-failed': 'Network error. Check your internet connection.',
        'permission-denied': 'Firebase rejected the request. Check that the Firestore rules are deployed for this project.',
        'auth/operation-not-allowed': 'Email/password sign-in is disabled. Enable it in Firebase Console under Authentication > Sign-in method.',
        'auth/configuration-not-found': 'Firebase Authentication is not set up for this project. In Firebase Console, open Authentication, select Get started, and enable the Email/Password provider.',
        'auth/unauthorized-domain': 'This address is not authorized for Firebase Authentication. Open the app at http://localhost:8080.',
        'auth/api-key-not-valid': 'The Firebase API key is invalid. Check js/firebase.config.js.',
        'auth/invalid-api-key': 'The Firebase API key is invalid. Check js/firebase.config.js.'
    };
    return map[code] || `Sign-in failed${code ? ` (${code})` : ''}. Check your Firebase Authentication settings and try again.`;
}

async function isAdminUser(uid) {
    if (!uid) return false;
    try {
        const adminDoc = await getDoc(doc(db, 'admins', uid));
        return adminDoc.exists();
    } catch {
        return false;
    }
}

function getDashboardUrl(isAdmin) {
    return isAdmin ? 'admin/admin-dashboard.html' : 'dashboard.html';
}

// If already logged in on login/register page → redirect to the correct dashboard
const isAuthPage = !!document.getElementById('loginBtn') || !!document.getElementById('registerBtn');
if (isAuthPage) {
    onAuthStateChanged(auth, async (user) => {
        if (!user) return;
        const admin = await isAdminUser(user.uid);
        window.location.href = getDashboardUrl(admin);
    });
}

window.login = async () => {
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    if (!email || !password) {
        showAuthError('Please enter both email and password.');
        return;
    }

    const btn = document.getElementById('loginBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
    hideAuthError();
    try {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        const user = credential.user;
        const admin = await isAdminUser(user.uid);
        window.location.href = getDashboardUrl(admin);
    } catch (error) {
        showAuthError(friendlyError(error.code));
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Sign In'; }
    }
};

window.registerUser = async () => {
    const name = document.getElementById('fullName').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (!name || !email || !password) {
        showAuthError('Please complete all fields.');
        return;
    }

    if (password !== confirmPassword) {
        showAuthError('Passwords do not match.');
        return;
    }

    if (password.length < 6) {
        showAuthError('Password must be at least 6 characters.');
        return;
    }

    const btn = document.getElementById('registerBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Creating account…'; }
    hideAuthError();
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', user.uid), {
            fullName: name,
            email: email,
            role: 'user',
            createdAt: serverTimestamp()
        });
        addActivityToBatch(batch, user.uid, {
            action: 'created',
            entityType: 'user',
            entityId: user.uid,
            title: name
        });
        await batch.commit();
        window.location.href = 'dashboard.html';
    } catch (error) {
        showAuthError(friendlyError(error.code));
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Create Account'; }
    }
};

window.signOut = async (event) => {
    event?.preventDefault();
    try {
        await firebaseSignOut(auth);
        window.location.href = 'index.html';
    } catch (error) {
        alert(error.message);
    }
};

function bindAuthEvents() {
    bindPasswordToggles();
    const loginBtn = document.getElementById('loginBtn');
    if (loginBtn) {
        loginBtn.addEventListener('click', window.login);
    }

    const registerBtn = document.getElementById('registerBtn');
    if (registerBtn) {
        registerBtn.addEventListener('click', window.registerUser);
    }

    const signoutEls = document.querySelectorAll('.signout-button, [data-signout]');
    signoutEls.forEach((el) => {
        el.addEventListener('click', window.signOut);
    });

    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    [emailInput, passwordInput].forEach((input) => {
        input?.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                if (document.getElementById('loginBtn')) window.login();
                if (document.getElementById('registerBtn')) window.registerUser();
            }
        });
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindAuthEvents);
} else {
    bindAuthEvents();
}
