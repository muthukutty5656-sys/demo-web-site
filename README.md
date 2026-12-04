# FIX FOCAL TECHNOLOGY — Premium website

A seven-page responsive website with a Node.js/Express backend, SQLite database, vendor registration, sales enquiry capture, admin dashboard, project listing management, secure session login and SMTP email notifications.

## Pages
1. Home `/`
2. About `/about.html`
3. Services `/services.html`
4. Projects `/projects.html`
5. Vendor Registration `/vendor.html`
6. Contact `/contact.html`
7. Admin Login `/admin`

## Important before publishing
- The project names supplied by the company are shown as portfolio listings. The included SVGs are illustrative placeholders, not actual project photographs or proof of project completion.
- Replace placeholders with your own approved installation/site photographs.
- Confirm permission to display customer/company names and project references before publishing.
- The admin password previously shared in chat is deliberately **not** embedded in this source. Create a new strong password and store only its bcrypt hash in `.env`.
- Configure SMTP credentials before expecting form submissions to email `fixfocalservice@gmail.com`. Until SMTP is configured, forms are saved in the database and the user sees a notice that email is not configured.
- This is a Node.js application. Existing hosting must support Node.js applications, persistent storage and HTTPS. Standard static-only hosting will not run this backend.

## Run on Windows
1. Install Node.js 20 LTS or newer.
2. Extract the ZIP.
3. Open Command Prompt in the extracted folder.
4. Run `npm install`.
5. Copy `.env.example` to `.env`.
6. Generate a new secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and put it in `SESSION_SECRET`.
7. Generate an admin password hash: `node scripts/hash-password.js "YOUR-NEW-STRONG-PASSWORD"`; copy the output into `ADMIN_PASSWORD_HASH`.
8. Fill SMTP values in `.env`:
   - `SMTP_HOST` (your email provider's SMTP host)
   - `SMTP_PORT` (usually 587)
   - `SMTP_SECURE=false` for STARTTLS on 587
   - `SMTP_USER` and `SMTP_PASS` (mailbox/app password)
   - `ENQUIRY_TO=fixfocalservice@gmail.com`
9. Run `npm start`.
10. Open `http://localhost:3000`.

## Hosting deployment
Upload the project to a Node.js-capable hosting environment, set the environment variables in the hosting control panel, install dependencies (`npm install`), and start with `npm start`. Point `fixfocal.in` to the host and enable its HTTPS certificate. Confirm the host supports persistent disk storage for `data/fixfocal.sqlite` and `public/uploads/`. If your current plan is cPanel shared hosting, check its **Setup Node.js App** feature first; otherwise this app needs a Node-capable VPS/platform.

## Email setup
The server uses Nodemailer SMTP. Do not put SMTP credentials in frontend JavaScript. Use an app password or provider SMTP credential, not your normal mailbox password where the provider supports app passwords.

## Admin
Open `/admin`. The username defaults to `fixfocal`; set `ADMIN_USERNAME` in `.env` to change it. Password verification uses bcrypt. Sessions are stored in SQLite, use HTTP-only/SameSite cookies, and require `SESSION_SECRET`. HTTPS is required in production for secure cookies.

## Database and backups
SQLite database: `data/fixfocal.sqlite`. Uploaded vendor files: `public/uploads/`. Back up both regularly. Restrict server file access and keep backups off the web root.

## Project image replacement
Replace:
- `public/assets/hero-security.svg`
- `public/assets/installation-placeholder.svg`
- `public/assets/project-placeholder.svg`

Use properly licensed/owned JPG or PNG images and update the relevant `<img src>` references in the HTML pages.

## Security notes
- Use HTTPS.
- Keep `.env` private and out of version control.
- Change the admin password if it has ever been shared.
- Keep Node.js and dependencies updated.
- Use a strong, unique SMTP credential.
- Configure host-level backups and access controls.
- Consider adding CSRF protection, audit logs, antivirus scanning for uploads and a dedicated managed database before scaling to a high-volume production deployment.
