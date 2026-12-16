import { auth, db } from './firebase.config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

/**
 * Checks that the currently signed-in user exists in the Firestore 'admins'
 * collection. If not authenticated or not an admin, redirects to admin login.
 *
 * Call this at the top of every admin page script.
 */
export async function requireAdmin() {
    return new Promise((resolve) => {
        onAuthStateChanged(auth, async (user) => {
            if (!user) {
                // Not logged in at all — go to admin login
                window.location.href = getAdminRoot() + 'login.html';
                return;
            }

            // Check Firestore admins collection for this UID
            try {
                const adminDoc = await getDoc(doc(db, 'admins', user.uid));
                if (!adminDoc.exists()) {
                    // Keep the user's session; Firestore rules still protect admin data.
                    window.location.href = `${getAdminRoot()}login.html?error=unauthorized&uid=${encodeURIComponent(user.uid)}`;
                    return;
                }
                // ✅ Confirmed admin
                resolve(user);
            } catch (err) {
                console.error('Admin check failed:', err);
                window.location.href = getAdminRoot() + 'login.html?error=check_failed';
            }
        });
    });
}

/**
 * Sign the admin out and redirect to admin login.
 */
export async function adminSignOut() {
    try {
        await firebaseSignOut(auth);
    } finally {
        window.location.href = getAdminRoot() + 'login.html';
    }
}

/**
 * Returns relative path to the admin/ folder based on the current page location.
 * Works whether called from inside admin/ or from the root.
 */
function getAdminRoot() {
    const path = window.location.pathname;
    // If we're inside /admin/... pages, root is ./
    if (path.includes('/admin/')) return './';
    // Otherwise from project root
    return 'admin/';
}
