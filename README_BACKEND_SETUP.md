# Pahado Café — Gmail enquiry backend

This project is published as a static GitHub Pages website. GitHub Pages cannot run a private server or safely hold a Gmail password, so the contact form now calls a separate Node.js API. The API sends each enquiry to **nikhilcn637@gmail.com** using Gmail SMTP.

## What the backend emails

- Enquiry reference number and submission time (IST)
- Customer name
- Mobile number
- Customer email address (set as Reply-To)
- Complete message / enquiry

The website only displays the successful submission message after the email API returns success. If the email service is unavailable, the form stays filled in and shows an error instead of falsely claiming the enquiry was sent.

## 1. Create a Gmail App Password

1. Sign in to the Gmail account configured as `SMTP_USER` (the sending account).
2. Turn on 2-Step Verification in the Google Account security settings.
3. Open the Google Account **App Passwords** page and create an app password for this website/backend. Google may not show this option for every account or account configuration.
4. Copy the generated App Password. Do not use your normal Gmail password.
5. Never paste this password into `index.html`, GitHub, a public issue, or a chat. It belongs only in the backend environment variables.

Official Google guidance: https://support.google.com/accounts/answer/185833

## 2. Deploy the backend on Render

1. Push this updated project to the GitHub repository.
2. Sign in to Render and choose **New → Blueprint** (or create a Node Web Service using `backend` as the root directory).
3. Select this repository. Render reads `render.yaml` and creates the `pahado-cafe-email-api` service.
4. In the service's Environment settings, add these secret values:
   - `SMTP_USER` = the Gmail account used to send the email (keep the existing sender account unless you want to switch it too)
   - `SMTP_APP_PASSWORD` = the 16-character App Password from step 1
5. Set `OWNER_EMAIL` to `nikhilcn637@gmail.com` so enquiries arrive in the new inbox. Keep `SMTP_USER` as the Gmail sender account and use an App Password generated for that sender account. If the Render service already exists, update `OWNER_EMAIL` in Render → Environment as well, then redeploy. Confirm `FRONTEND_ORIGINS` contains the exact public website origin. The expected origin is `https://priyanshu5187.github.io` (the repository project path is not part of an origin).
6. Deploy the service. Open `https://YOUR-SERVICE-NAME.onrender.com/health`. It should return JSON with `"status":"ok"`.

Do not share the Render environment variable values or commit a real `.env` file.

## 3. Connect the frontend to the API

Open `index.html` and find this line near the top of the application configuration:

```js
const BACKEND_API_URL = 'https://YOUR-BACKEND-NAME.onrender.com';
```

Replace the placeholder with the actual Render service URL, without a trailing slash. Commit and push the updated `index.html`. GitHub Pages will publish the change through the existing workflow.

## 4. Test the enquiry form

1. Open the live website and scroll to Contact.
2. Enter a test name, mobile number, email address and message.
3. Click **Send Customer Enquiry**.
4. Confirm the website displays an enquiry reference and that the complete email arrives in `nikhilcn637@gmail.com`.
5. Reply to the email to verify that Reply-To points to the customer's email address.

If sending fails, inspect the Render service logs. Common causes are an incorrect App Password, 2-Step Verification not enabled, or an incorrect `FRONTEND_ORIGINS` value.

## Local development

```bash
cd backend
npm install
cp .env.example .env
# Edit backend/.env with the real Gmail App Password.
npm start
```

For local testing, set `BACKEND_API_URL` in `index.html` to `http://localhost:3000` and keep the localhost origin in `FRONTEND_ORIGINS`.

## Reservation notifications

The reservation form still uses the separate Web3Forms integration. Its actual delivery inbox is configured in the Web3Forms account associated with the access key; changing the `Recipient` field in the browser payload does not by itself change that account-level destination. Set the notification/recipient email in that Web3Forms account to `nikhilcn637@gmail.com` if reservation alerts should also arrive there. The current frontend key is still a placeholder until a real Web3Forms access key is added.

## Important limitations in the existing site

- This backend sends enquiry emails; it does not create a central database of submissions. The existing browser dashboard stores its data in each visitor's own `localStorage`, which is not a shared database across customers or devices. Gmail is the reliable record for these enquiry submissions.
- The existing owner dashboard login is implemented in public browser JavaScript. It is not secure authentication and must not be used to protect private customer records. A real protected dashboard requires server-side authentication and server-side data storage.
- The current reservations flow still uses the previous Web3Forms integration. This backend change is for the **Send Customer Enquiry** form only.
