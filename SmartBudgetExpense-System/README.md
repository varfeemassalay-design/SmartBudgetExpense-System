# Smart Budget Expense System

> A sleek web‑app for tracking personal expenses, budgets, and financial reports.

## ✨ Overview
This project demonstrates a **modern, responsive UI** built with vanilla HTML, CSS, and JavaScript. It integrates **Firebase v10** (Auth & Firestore) for user authentication, data storage, and an **admin panel** that is protected by a Firestore‑based admin‑guard.

## 🛠️ Features
- **User authentication** (email/password) with Firebase Auth.
- **Expense, budget, and transaction management** stored in Firestore.
- **System activity history** for account, budget, and transaction changes, available to administrators.
- **Income and expense progress charts**, with budget utilization bars and 80%/100% threshold alerts.
- **Transaction notifications** with active budget warnings after each add, edit, or delete.
- **Admin‑only area** (`admin/` pages) that checks a Firestore `admins` collection before granting access.
- **Responsive design** with a clean, premium aesthetic (gradient accents, smooth hover animations).
- **Local development server** (`node server.js`).

## 📦 Prerequisites
- **Node.js** (for the included static-file server; no npm packages required).
- A **Firebase project** with Auth (email/password) and Firestore enabled.
- An **`admins`** collection in Firestore containing documents whose IDs match the UID of admin users.

## ⚙️ Setup
1. Clone or copy the repository into a folder, e.g. `SmartBudgetExpense-System`.
2. Open `js/firebase.config.js` and replace the placeholder config with your own Firebase project credentials (API key, projectId, etc.).
3. In Firebase Console, open **Authentication**, select **Get started**, then enable **Email/Password** under **Sign-in method**.
4. Open `admin/login.html` and create the first administrator. If setup was interrupted after Firebase Authentication created an admin-only account, use that same email and password to finish setup while no bootstrap record exists. A normal account with a `users/{uid}` profile cannot be promoted through this flow. Later administrators must be assigned in Firestore:
   ```js
   // In the Firebase console → Firestore → Collection
   // Create a collection named "admins"
   // Add a document where the document ID equals the UID of the admin user.
   ```

## ▶️ Running locally
```sh
# From the project root directory
node server.js
```
Open your browser to `http://localhost:8080`. Use the **Login** page for normal users and click **Admin access** to be redirected to `admin/login.html`.

## 🔐 Admin Access Workflow
1. Visit `admin/login.html`.
2. Sign in with an email/password that belongs to a Firebase Auth user.
3. The login script (`js/admin-login.js`) checks the `admins` collection and shows the UID to register if access is denied.
4. If the UID is present, you are forwarded to `admin/admin-dashboard.html`; otherwise you return to admin login with your user session active and the UID needed for administrator assignment.
5. All admin pages (`admin/index.html`, `admin/admin-dashboard.html`, etc.) import `js/admin-auth.js` which continuously enforces the same guard.

Deploy the Firestore rules before testing activity history or transaction/budget changes:
```sh
firebase deploy --only firestore:rules
```

## 🎨 Styling
The UI uses custom CSS (`css/style.css` and `css/admin.css`) featuring:
- Gradient backgrounds and subtle glass‑morphism effects.
- Hover transitions for buttons and cards.
- A dark‑mode friendly color palette.

## 📂 Project Structure
```
SmartBudgetExpense-System/
│   index.html           # User login page
│   register.html        # User registration page
│   dashboard.html       # Financial overview
│   budgets.html         # Budget management
│   transactions.html    # Income and expense management
│   reports.html         # Date-filtered summaries, CSV export, and print-to-PDF
│   settings.html        # Account and display preferences
│   js/
│       firebase.config.js   # Firebase init & exports
│       auth.js              # User auth logic
│       admin-auth.js        # Admin guard (imported on admin pages)
│       admin-login.js       # Admin sign‑in page logic
│       admin.js             # Admin panel data fetching
│   css/
│       style.css            # Global styles
│       admin.css            # Admin UI styles
│   admin/
│       login.html           # Admin login UI
│       index.html           # Entry point for admin area (redirects)
│       admin-dashboard.html # Dashboard with summary cards
│       reports.html         # Platform reports
│       users.html           # Registered user list
└── README.md                # <-- you are reading it now
```

## 🚀 Deployment
From the workspace folder containing `firebase.json`, deploy the Firestore rules with:

```sh
firebase deploy --only firestore:rules
```

The workspace Firebase configuration deploys the rules from `SmartBudgetExpense-System/firestore.rules`. Because the app is static, its frontend can also be hosted on Firebase Hosting, Netlify, Vercel, GitHub Pages, or another static-site provider. Ensure `js/firebase.config.js` points to the Firebase project you intend to use.

## 📄 License
This demo project is provided under the **MIT License** – feel free to fork, modify, and use it in your own applications.

---
*Built with love by the Smart Budget team. Happy budgeting!*
