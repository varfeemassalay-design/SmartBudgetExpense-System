
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCa0_wIDlHxSaTKOU3M0sas7eyjupQ-SaY",
  authDomain: "smart-budget-expense-system.firebaseapp.com",
  projectId: "smart-budget-expense-system",
  storageBucket: "smart-budget-expense-system.firebasestorage.app",
  messagingSenderId: "688777580899",
  appId: "1:688777580899:web:63128ea5fcf2636c120356",
  measurementId: "G-NQZZS51GK9"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };
