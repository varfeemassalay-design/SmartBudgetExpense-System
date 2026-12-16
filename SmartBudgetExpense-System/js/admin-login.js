import { auth, db } from './firebase.config.js';
import { 
    signInWithEmailAndPassword, 
    createUserWithEmailAndPassword,
    signOut as firebaseSignOut, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { doc, getDoc, writeBatch } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { addActivityToBatch } from './activity.js';

let completingFirstAdminSetup = false;

function showError(msg) {
    const banner = document.getElementById('errorBanner');
    banner.textContent = msg;
    banner.style.display = 'block';
}

function hideError() {
    const banner = document.getElementById('errorBanner');
    banner.style.display = 'none';
}

function friendlyAuthError(error) {
    switch (error?.code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
            return 'The email or password is not valid. If the account already exists, enter its correct password. Do not use this page to reuse another account unless you created it for this app.';
        case 'auth/email-already-in-use':
            return 'That email already belongs to another account. Enter its correct password or use a different admin email.';
        case 'auth/operation-not-allowed':
            return 'Email/Password sign-in is disabled. In Firebase Console, open Authentication > Sign-in method and enable Email/Password.';
        case 'auth/configuration-not-found':
            return 'Firebase Authentication is not set up. In Firebase Console, open Authentication > Get started, then enable Email/Password.';
        case 'auth/invalid-email':
            return 'Enter a valid email address.';
        case 'auth/weak-password':
            return 'Choose an admin password with at least 6 characters.';
        case 'auth/network-request-failed':
            return 'Network error. Check your internet connection and try again.';
        case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
        case 'auth/api-key-not-valid':
            return 'The Firebase API key in js/firebase.config.js is invalid. Check the Firebase project configuration.';
        default:
            return error?.message || 'Firebase could not process this account.';
    }
}

// If an error code is in the URL, show the appropriate message
const params = new URLSearchParams(window.location.search);
if (params.get('error') === 'unauthorized') {
    const uid = params.get('uid');
    showError(uid
        ? `This is a standard user account, not an administrator. Your session remains active. Register this UID in Firestore's admins collection to grant access: ${uid}`
        : 'This is a standard user account, not an administrator. Sign in with an admin account; your user session remains active.');
} else if (params.get('error') === 'check_failed') {
    showError('Admin verification failed. Please try again.');
}

async function hasAdminAccount() {
    const bootstrap = await getDoc(doc(db, 'app_config', 'bootstrap'));
    return bootstrap.exists() && bootstrap.data().adminCreated === true;
}

async function updateSetupFieldVisibility() {
    const confirmGroup = document.getElementById('confirmPasswordGroup');
    const setupMessage = document.getElementById('setupMessage');
    const loginBtn = document.getElementById('adminLoginBtn');
    const createBtn = document.getElementById('createAdminBtn');

    try {
        const adminExists = await hasAdminAccount();
        if (confirmGroup) confirmGroup.hidden = adminExists;
        if (setupMessage) setupMessage.hidden = adminExists;
        if (loginBtn) loginBtn.hidden = !adminExists;
        if (createBtn) createBtn.hidden = adminExists;
    } catch (error) {
        console.error('Could not check admin setup:', error);
        showError(`Could not check admin setup: ${friendlyAuthError(error)}`);
        if (loginBtn) loginBtn.disabled = true;
        if (createBtn) createBtn.disabled = true;
    }
}

async function createFirstAdmin() {
    hideError();
    completingFirstAdminSetup = true;
    const email = document.getElementById('adminEmail').value.trim();
    const password = document.getElementById('adminPassword').value;
    const confirmPassword = document.getElementById('adminConfirmPassword').value;
    const createBtn = document.getElementById('createAdminBtn');

    if (!email || !password || !confirmPassword) {
        showError('Complete all fields to create the first admin account.');
        completingFirstAdminSetup = false;
        return;
    }
    if (password.length < 6) {
        showError('The password must be at least 6 characters.');
        completingFirstAdminSetup = false;
        return;
    }
    if (password !== confirmPassword) {
        showError('Passwords do not match.');
        completingFirstAdminSetup = false;
        return;
    }

    createBtn.disabled = true;
    createBtn.textContent = 'Creating account…';

    let setupUserUid = null;
    try {
        if (!await hasAdminAccount()) {
            let credential;
            try {
                credential = await createUserWithEmailAndPassword(auth, email, password);
                setupUserUid = credential.user.uid;
            } catch (error) {
                if (error.code === 'auth/email-already-in-use') {
                    credential = await signInWithEmailAndPassword(auth, email, password);
                    const userProfile = await getDoc(doc(db, 'users', credential.user.uid));
                    if (userProfile.exists()) {
                        throw new Error('STANDARD_ACCOUNT');
                    }
                    setupUserUid = credential.user.uid;
                } else {
                    throw error;
                }
            }

            const batch = writeBatch(db);
            const adminRef = doc(db, 'admins', credential.user.uid);
            const adminAlreadyExists = (await getDoc(adminRef)).exists();
            batch.set(adminRef, {
                email,
                role: 'admin',
                createdAt: new Date().toISOString()
            });
            batch.set(doc(db, 'app_config', 'bootstrap'), {
                adminCreated: true,
                createdAt: new Date().toISOString(),
                firstAdminUid: credential.user.uid
            });
            addActivityToBatch(batch, credential.user.uid, {
                action: adminAlreadyExists ? 'updated' : 'created',
                entityType: 'admin',
                entityId: credential.user.uid,
                title: email
            });
            await batch.commit();
            window.location.href = 'admin-dashboard.html';
            return;
        }
        showError('An administrator account already exists. Use Sign In instead.');
    } catch (error) {
        console.error('First admin creation failed:', error);
        if (error.message === 'STANDARD_ACCOUNT') {
            showError('This email belongs to a standard user account. Use a separate admin email for first-time setup.');
        } else if (error.code === 'auth/invalid-credential' || error.code === 'auth/wrong-password') {
            showError('That email already has an account. Enter its correct password to finish the initial administrator setup.');
        } else {
            showError('Could not create the first admin account: ' + friendlyAuthError(error));
        }
        if (setupUserUid && auth.currentUser?.uid === setupUserUid) await firebaseSignOut(auth);
    } finally {
        completingFirstAdminSetup = false;
        createBtn.disabled = false;
        createBtn.textContent = 'Create First Admin Account';
    }
}

// If already signed in as an admin, skip straight to the dashboard
onAuthStateChanged(auth, async (user) => {
    if (!user || completingFirstAdminSetup) return;
    try {
        const adminDoc = await getDoc(doc(db, 'admins', user.uid));
        if (adminDoc.exists()) {
            window.location.href = 'admin-dashboard.html';
        } else {
            showError(`This is a standard user account. Use an administrator account to continue. UID: ${user.uid}`);
        }
    } catch (error) {
        console.error('Could not verify the current admin session:', error);
    }
});

async function handleAdminLogin() {
    hideError();
    const email = document.getElementById('adminEmail').value.trim();
    const password = document.getElementById('adminPassword').value;
    const btn = document.getElementById('adminLoginBtn');

    if (!email || !password) {
        showError('Please enter both email and password.');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Verifying…';

    let user = null;
    try {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        user = credential.user;
        console.log('Successfully signed in user:', user.uid);
    } catch (error) {
        console.log('Sign in failed:', error.code, error.message);
        if (error.code === 'auth/user-not-found') {
            showError('No admin account found with that email.');
            btn.disabled = false;
            btn.textContent = 'Sign In as Admin';
            return;
        } else if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
            showError('Invalid email or password. Please try again.');
            btn.disabled = false;
            btn.textContent = 'Sign In as Admin';
            return;
        } else {
            showError(friendlyAuthError(error));
            btn.disabled = false;
            btn.textContent = 'Sign In as Admin';
            return;
        }
    }

    try {
        const adminDoc = await getDoc(doc(db, 'admins', user.uid));
        if (!adminDoc.exists()) {
            showError(`This account is not an administrator. Register its Firebase Auth UID in Firestore's admins collection to grant admin access: ${user.uid}`);
            btn.disabled = false;
            btn.textContent = 'Sign In as Admin';
            return;
        }

        window.location.href = 'admin-dashboard.html';
    } catch (dbError) {
        console.error('Firestore admin verification failed:', dbError);
        showError('Firestore access failed: ' + dbError.message + '. Please check your Firestore security rules.');
        await firebaseSignOut(auth);
        btn.disabled = false;
        btn.textContent = 'Sign In as Admin';
    }
}

async function bindAdminEvents() {
    const adminBtn = document.getElementById('adminLoginBtn');
    if (adminBtn) {
        adminBtn.addEventListener('click', handleAdminLogin);
    }
    const createBtn = document.getElementById('createAdminBtn');
    if (createBtn) createBtn.addEventListener('click', createFirstAdmin);
    await updateSetupFieldVisibility();

    // Allow pressing Enter to submit
    ['adminEmail', 'adminPassword', 'adminConfirmPassword'].forEach((id) => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    if (createBtn && !createBtn.hidden) createFirstAdmin();
                    else handleAdminLogin();
                }
            });
        }
    });

    window.handleAdminLogin = handleAdminLogin;
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindAdminEvents);
} else {
    bindAdminEvents();
}
