# CertVerify – Certificate Verification System Using Blockchain

**Phase II frontend**, version 0.10 (CSD415, Project Group 6, GEC Thrissur).

A common platform for any college. Each college’s admin issues degree
certificates (details + PDF) in that college’s name. Students view them,
download the PDF and share them with a QR code. Employers check them on a public
page, with no login. The demo includes two colleges (GEC Thrissur and GEC
Kozhikode) to show that each admin sees only their own college’s certificates.

## Current status

| Part | Status |
| --- | --- |
| Admin and student portals | Working |
| PDF storage on IPFS (Pinata), through the backend | Working |
| ERC-721 smart contract on the Sepolia test network | Deployed: `0xdd0A28E5Ef5f52095A279fD756B95e5095088db9` |
| Recording each certificate on the blockchain when it is issued | Working, through the backend |
| Employer page: scan QR or upload PDF | Working |
| Revoking a certificate | Backend only, no button in the website yet |
| MongoDB (accounts, verification logs) | Not started |
| Secure login (JWT) | Not started, the login is a browser-only demo |

The smart contract stores the file’s IPFS CID, the issue time and whether the
certificate is revoked. Names and marks are not written to the blockchain.

## Demo login

| Role | Username | Password |
| --- | --- | --- |
| Admin, GEC Thrissur | `gect.admin` | `admin123` |
| Admin, GEC Kozhikode | `geck.admin` | `admin123` |
| Employer | no login: open `/verify` | – |
| Student | any student ID that has a certificate, e.g. `TCR22CS008` or `KKE22CS017` | `student123` |

- An **admin** issues certificates in their own college’s name and sees only
  their college’s certificates and students.
- A **student** sees only their own certificates and cannot open the admin pages.
- An **employer** only needs the Verify page.
- Signed-out visitors see the start page, the Verify page and the About page.

To add a demo college, add it to `INSTITUTIONS` in `src/utils/constants.js`
and give it an admin in `DEMO_ADMINS` in `src/services/auth.js`.

This is **not real security**: passwords are checked in the browser. The backend’s
issue and revoke addresses have no login check yet either, so do not host the
backend publicly until that is added. Next step:
replace `checkDemoLogin()` in `src/services/auth.js` with a call to the backend
(e.g. `POST /api/auth/login` returning a JWT). The login page, protected routes
and logout stay the same.

---

## 1. Requirements

- **Node.js 20.19+ or 22.12+** (check with `node -v`). Download the LTS version from https://nodejs.org
- A modern browser (Chrome, Edge or Firefox)

## 2. Run the project

```bash
cd frontend
npm install        # installs everything listed in package.json (first time only)
npm run dev        # starts the app at http://localhost:5173
```

Open http://localhost:5173 in your browser. Stop the server with `Ctrl + C`.

Other commands:

```bash
npm run build      # creates an optimised version in the dist/ folder
npm run preview    # serves that dist/ folder locally to test it
```

If you ever create a fresh Vite project yourself, these are the extra packages it needs:

```bash
npm install react-router-dom qrcode.react jsqr idb-keyval jspdf lucide-react
```

## Connecting to the backend

| Action | Request |
| --- | --- |
| Issue a certificate | `POST /api/certificates/issue` (PDF + certificate details) |
| Check a QR code | `POST /api/certificates/verify-qr` (`{ "payload": "text from the QR" }`) |
| Check a PDF | `POST /api/certificates/verify-pdf` (the PDF) |

When a certificate is issued, the backend hashes the PDF, stores it on IPFS and
records it on Sepolia. It returns the fingerprint, IPFS CID, token ID and
transaction hash. The website shows the token ID and an Etherscan link.

- Start the backend first: `cd ../backend`, `npm install`, then `npm start`
  (needs `backend/.env`, see `backend/.env.example`).
- Issuing waits for a Sepolia block, so it takes longer than saving a normal form.
- If the backend is off, certificates are kept in the browser only. They are not
  on the blockchain and cannot be verified.

Optional settings, in `frontend/.env` (restart `npm run dev` after changing them):

| Setting | Use |
| --- | --- |
| `VITE_API_URL` | Backend address. Default: `http://localhost:5000` |
| `VITE_PUBLIC_URL` | Address of the hosted website. When set, new QR codes hold a link that opens the Verify page on a phone. When not set, they hold readable text. |

The code for this is in `src/services/api.js`.

## 3. Dependencies

| Package | Why it is used |
| --- | --- |
| `react`, `react-dom` | The UI library |
| `vite`, `@vitejs/plugin-react` | Development server and build tool |
| `react-router-dom` | Navigation between Home, Admin and Student pages |
| `qrcode.react` | Draws the QR code for each certificate |
| `jsqr` | Reads QR codes from the camera or an image |
| `idb-keyval` | Simple way to save PDF files in the browser’s IndexedDB |
| `jspdf` | Generates realistic sample certificate PDFs for the demo |
| `lucide-react` | Icons |

## 4. Folder structure

```
frontend/
├── index.html                 Page shell; loads fonts and src/main.jsx
├── package.json               Dependencies and npm scripts
├── vite.config.js             Vite settings
├── vercel.json                Lets page links work when deployed on Vercel
├── public/favicon.svg
└── src/
    ├── main.jsx               Starts React
    ├── App.jsx                All routes (see the comment at the top)
    ├── index.css              All styles, split into numbered sections
    ├── layouts/
    │   ├── PublicLayout.jsx         Top bar + page + footer (landing, verify, about)
    │   └── AppLayout.jsx            Sidebar + page (dashboards, login required)
    ├── pages/
    │   ├── LandingPage.jsx          Project title, illustration and login box (/ and /login)
    │   ├── AboutPage.jsx            How it works (/about)
    │   ├── VerifyPage.jsx           Employers check a QR code or PDF (/verify)
    │   ├── AdminDashboard.jsx       Admin overview and certificate table (/admin)
    │   ├── IssueCertificatePage.jsx Issue form (/admin/issue)
    │   ├── StudentDashboard.jsx     Student's own certificates (/student)
    │   └── NotFound.jsx
    ├── components/
    │   ├── Sidebar.jsx, Footer.jsx, Logo.jsx, PageHeader.jsx
    │   ├── LoginCard.jsx            Admin / Student login form
    │   ├── ProtectedRoute.jsx       Lets only allowed roles open a page
    │   ├── CertificateForm.jsx      Issue form + validation
    │   ├── FormField.jsx            Label + input/select + error text
    │   ├── FileDropzone.jsx         PDF picker with drag and drop
    │   ├── CertificateTable.jsx     Search + table of records
    │   ├── CertificateSlip.jsx      Paper-style card with the QR code
    │   ├── CertificateDetails.jsx   Full list of a record’s fields
    │   ├── CertificateViewer.jsx    "View" pop-up: PDF + details + QR
    │   ├── PdfPreview.jsx           Shows/opens/downloads the PDF
    │   ├── QRCodeBlock.jsx          QR code + "Download QR"
    │   ├── QrScanner.jsx           Camera and QR image reader
    │   ├── VerificationResult.jsx  Genuine / changed / revoked / not found
    │   ├── BackendStatus.jsx       Warning when the server is off
    │   ├── LandingIllustration.jsx  Drawing on the start page
    │   ├── Modal.jsx, StatCard.jsx, EmptyState.jsx, Spinner.jsx, CopyButton.jsx
    ├── context/
    │   ├── CertificateContext.jsx   Shared certificate data
    │   ├── AuthContext.jsx          Who is logged in (admin or student)
    │   └── ToastContext.jsx         Success / error pop-up messages
    ├── hooks/
    │   ├── usePdfUrl.js            Loads a stored PDF for display
    │   └── useBackendStatus.js     Checks if the server is running
    ├── services/
    │   ├── storage.js               localStorage + IndexedDB (replace with API calls later)
    │   ├── api.js                   Calls the backend (issue, verify)
    │   ├── auth.js                  Demo login check (replace with the login API later)
    │   ├── certificatePdf.js        Builds sample certificate PDFs
    │   └── sampleData.js            The demo students
    └── utils/
        ├── validation.js            Every form rule in one place
        ├── certificateId.js         Unique IDs like CERT-2026-K7QM-4XPA
        ├── fileHelpers.js           SHA-256 hash, PDF check, downloads
        ├── explorer.js              Etherscan links
        ├── qrPayload.js             What text goes inside the QR code
        ├── formatters.js            Dates, file sizes, initials
        └── constants.js             Colleges, courses, limits
```

**How data flows:** `CertificateContext` holds the list of certificates. The Admin
page adds to it; the Student page reads from it. Every change is saved through
`services/storage.js`, so data survives a refresh. When MongoDB is
added, `storage.js` is the main file to replace with calls to the backend. The
Verify page does not use browser storage: it always asks the backend.

## 5. Features

**Admin portal (`/admin` and `/admin/issue`)**
- Form: student name, student ID, course, graduation year, PDF upload
- Validation: required fields, name/ID format, year range, duplicate certificate,
  same ID with a different name, PDF type, 5 MB limit, and a check that the file
  really is a PDF (not just renamed)
- Unique certificate ID generated on issue
- SHA-256 fingerprint of the PDF (the backend compares it when a PDF is verified)
- Token ID and Etherscan link after issuing
- “Generate a sample certificate” button, so the demo never needs a real PDF
- Searchable table with View, QR, Student view and Delete
- “Reset demo data” restores the sample records

**Student dashboard (`/student`)**
- A logged-in student sees only their own certificates
- An admin can look up any student ID (sample student buttons provided)
- Student details, every certificate, PDF view and download, QR view and download
- Remembers the last student; links like `/student?id=TCR22CS008` open a student directly

**Employer page (`/verify`)**
- Scan the QR code with the camera, upload a QR image, or upload the PDF
- Results: genuine, does not match, revoked, or not found
- Shows the college’s record, not the text inside the QR code, because anyone can
  print a QR code with a different name in it

## 6. Suggested demo for the review

1. **Log in as the GEC Thrissur admin** (`gect.admin` / `admin123`) and open *Issue certificate*.
2. Type a new student, click *Generate a sample certificate*, then *Issue certificate*.
   Show the token ID and open the transaction on Etherscan.
3. **Log out and log in as that student** (their ID / `student123`). Download the PDF and the QR.
4. **Log out and open Verify.** Scan or upload the QR: *Certificate is genuine*.
5. Upload the same PDF, then a changed copy of it, to show *Certificate does not match*.
6. Log in as the GEC Kozhikode admin (`geck.admin` / `admin123`) to show that each
   college sees only its own records.

The built-in sample students are not on the blockchain, so verify a certificate
you issued yourself.

**Before the review:** run the app once on the presentation laptop. Fonts load
from Google Fonts; without internet the app still works with system fonts.
Data lives in the browser you use, so practise in the same browser you will
present from (not an incognito window).

## 7. Known limits of this prototype

- The admin and student lists are per browser: another device or browser will not see it.
- Some phone browsers cannot show a PDF inside the page; *Open in new tab* and
  *Download PDF* still work.
- The camera works only on `localhost` or an `https` website. Uploading a QR image always works.
- Verifying a PDF needs the backend’s own record file (`backend/data/certificates.json`).
  Without it, the QR check still works but the PDF check says *not found*. MongoDB will replace this file.
