# College website and portal (frontend)

React 18 + Vite + React Router. No UI library. Talks to the Express backend in `../college-backend`.

Two parts share one app:

- **Public website** at `/` and `/programmes`, open to everyone. The programme lists come live from `GET /api/admission/programmes`; every Apply button sends people to sign in and then to the application form with that programme already picked.
- **Portal** at `/portal` and the role pages, after OTP sign-in.

## Make it your college

- Name, address, contact, headline, stats, news, open day date and the four apply steps: `src/site/content.js`.
- Pictures: paste a link for each one in `PHOTOS` at the top of `src/site/content.js` (a web link, or `/images/file.jpg` for a file in `public/images/`). Empty ones show a gradient.
- Colours and fonts: the variables at the top of `src/index.css` (deep green, gold, cream; Fraunces for headings, DM Sans for text, both installed from npm so they work offline).

## Run

1. Start the backend first (`npm run dev` in `college-backend`, port 4000).
2. In this folder:

```
npm install
npm run dev
```

3. Open http://localhost:5173 and sign in with a mobile number or email. In dev the OTP is printed in the backend terminal (`[DEV OTP] ...`).

Vite forwards every `/api/...` call to `http://localhost:4000`, so no CORS setup is needed in dev.
Change the target in `vite.config.js` if your backend runs elsewhere.

## Who sees what

The top menu depends on the roles in your token:

| Menu | Roles |
|---|---|
| My applications | APPLICANT |
| Review queue | ADMISSIONS_OFFICER, HEAD_OF_ADMISSIONS |
| Merit lists | HEAD_OF_ADMISSIONS |
| Refunds | ADMISSIONS_OFFICER, STUDENT_OFFICE, HEAD_OF_ADMISSIONS |
| My studies | STUDENT, or anyone with a student record |
| Teaching | FACULTY |
| Office | STUDENT_OFFICE, EXAM_CONTROLLER |
| Alumni | ALUMNI, STUDENT |
| Audit log | EXAM_CONTROLLER, HEAD_OF_ADMISSIONS |

A page you can open but lack the permission for shows "Not allowed" (the backend's 403).

## Payments in dev

Fee, event and donation pages create a FakePay order and then show a
**Simulate payment (FakePay)** button. It calls `POST /api/payments/dev/simulate-payment`,
which only exists when `NODE_ENV` is not `production`. The button is hidden in a production build.

## Folder map

```
src/
  site/             public website: content.js (your text), HomePage, ProgrammesPage, Layout (header/footer), site.css
  api.js            fetch wrapper, token in localStorage, 401 logs you out
  config.js         dropdown values (categories, document types, ...)
  nav.js            menu items and the roles that see them
  App.jsx           session, header, routes
  components/       ui.jsx (tables, forms, alerts, hooks), Payment.jsx
  pages/
    Login.jsx, Home.jsx
    applicant/      MyApplications, ApplicationDetail (form, uploads, submit, fee, offer)
    staff/          ReviewQueue, ReviewDetail, MeritLists, Refunds, AuditLog
    student/        StudentHome (student), FacultyHome (faculty)
    office/         OfficeHome (timetable, requests, jobs, events, campaigns, graduation, grade sheets)
    alumni/         AlumniHome (profile, directory, mentorship, jobs, events, giving)
```

## Build

```
npm run build     # output in dist/
```
