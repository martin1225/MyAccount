# MyAccount — One-time setup (product owner)

**Who does this:** you, once. End users never see any of it.
**Time:** about 30 minutes. A computer is easier, but a phone browser works.
**Cost:** RM0. Never add a credit card or billing account to any of these.

You will end with 3 secret codes and 3 normal codes, typed into GitHub (step 4).

**Already done for you:** the app is built, tested and set to publish automatically; the website,
privacy policy and terms are ready; the sign-in helper is built and set to publish itself; the
app finds the helper's address on its own. **You can try the app in demo mode right after step 1.**
**Never paste the secret codes into chat**, including to Claude.

| Step | Where | Time |
|---|---|---|
| 1 | GitHub: turn on Pages (then try the demo) | 1 min |
| 2 | Google Cloud: create the MyAccount project | 15 min |
| 3 | Cloudflare: free account for the sign-in helper | 10 min |
| 4 | GitHub: paste the codes, tap Run once | 5 min |
| 5 | Tell Claude "setup done" | — |

Screens change from time to time; if a button name differs slightly, pick the closest match.

---

## Step 1 — GitHub Pages (website hosting)

1. Open **github.com/martin1225/MyAccount** → **Settings** → **Pages** (left menu).
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Open the **Actions** tab → **Publish website and app** → **Run workflow** → **Run workflow**.
4. After about 2 minutes, open **https://martin1225.github.io/MyAccount/** in Safari → **Open MyAccount** → **Try the demo**.
   To keep it on your phone: Share button → **Add to Home Screen**.

---

## Step 2 — Google Cloud project

Use a Google account that will own MyAccount long-term (not a customer's account).

### 2a. Create the project
1. Go to **console.cloud.google.com** and accept the terms if asked.
   If it offers a free trial or asks for billing, **skip / close it**.
2. Top bar → project picker → **New project** → name **MyAccount** → **Create**. Make sure it is selected.

### 2b. Turn on the 3 Google services
Menu → **APIs & Services → Library**. Search for each, open it and press **Enable**:
- **Google Sheets API**
- **Google Drive API**
- **Google Picker API**

### 2c. Sign-in screen (Google Auth Platform)
Menu → **Google Auth Platform** (older screens: *APIs & Services → OAuth consent screen*) → **Get started**:
1. **App name:** `MyAccount` · **User support email:** your email → Next.
2. **Audience:** **External** → Next.
3. **Contact information:** your email → Next → agree → **Create**.

Then in the left menu:
- **Branding**
  - App home page: `https://martin1225.github.io/MyAccount/`
  - Privacy policy: `https://martin1225.github.io/MyAccount/privacy.html`
  - Terms of service: `https://martin1225.github.io/MyAccount/terms.html`
  - Authorised domain: `martin1225.github.io`
  - Save. (Leave the logo empty for now; adding one starts a longer Google review.)
- **Data Access** → **Add or remove scopes** → tick:
  - `.../auth/userinfo.email`
  - `.../auth/userinfo.profile`
  - `openid`
  - `.../auth/drive.file` (search "drive.file")
  - → **Update** → **Save**. All four are "non-sensitive"; if any says *sensitive* or *restricted*, untick it.
- **Audience** → **Publish app** → confirm. Status should read **In production**.
  (Important: in "Testing" mode Google signs everyone out every 7 days.)

### 2d. Sign-in client (2 codes)
**Google Auth Platform → Clients → Create client**:
- Application type: **Web application** · Name: `MyAccount web`
- **Authorised JavaScript origins → Add URI:** `https://martin1225.github.io`  (no `/MyAccount`, no trailing slash)
- Authorised redirect URIs: leave empty
- **Create.** Copy and keep:
  - **Client ID** (ends in `.apps.googleusercontent.com`) → normal code `GOOGLE_CLIENT_ID`
  - **Client secret** (starts with `GOCSPX-`) → **secret** `GOOGLE_CLIENT_SECRET`
    Google may show the secret only once — copy it now.

### 2e. File-picker key (1 code)
**APIs & Services → Credentials → Create credentials → API key**, then **Edit API key**:
- Name: `MyAccount picker`
- **Application restrictions:** *Websites* → add `https://martin1225.github.io/MyAccount/*`
- **API restrictions:** *Restrict key* → tick **Google Picker API** only
- **Save.** Copy the key → normal code `GOOGLE_PICKER_API_KEY`.
  (This key is visible inside the app by design; the restrictions above are what protect it.)

### 2f. Project number (1 code)
Menu → **Cloud overview → Dashboard** (or the project picker). Copy the **Project number** (digits only, not the project ID) → normal code `GOOGLE_PROJECT_NUMBER`.

---

## Step 3 — Cloudflare (sign-in helper)

1. Go to **dash.cloudflare.com/sign-up** → create a free account → verify your email. Do not add a payment method.
2. Left menu → **Workers & Pages** (newer screens: **Compute (Workers)**). If asked to choose a **workers.dev subdomain**, pick something like `myaccount-app` and confirm.
3. **Account ID:** shown on the Workers & Pages overview (right side) or under *Account home → ⋯ → Copy account ID* → **secret** `CLOUDFLARE_ACCOUNT_ID`.
4. **API token:** top-right profile icon → **My Profile → API Tokens → Create Token** → template **Edit Cloudflare Workers** → **Use template**
   - Account Resources: *Include → your account*
   - Zone Resources: *All zones* (you have none; that's fine)
   - **Continue to summary → Create Token** → copy it (shown once) → **secret** `CLOUDFLARE_API_TOKEN`.

---

## Step 4 — Put the codes into GitHub

**github.com/martin1225/MyAccount → Settings → Secrets and variables → Actions.**

**Secrets** tab → **New repository secret** (one at a time, name exactly as shown):

| Name | Value from |
|---|---|
| `GOOGLE_CLIENT_SECRET` | Step 2d |
| `CLOUDFLARE_API_TOKEN` | Step 3.4 |
| `CLOUDFLARE_ACCOUNT_ID` | Step 3.3 |

**Variables** tab → **New repository variable**:

| Name | Value from |
|---|---|
| `GOOGLE_CLIENT_ID` | Step 2d |
| `GOOGLE_PICKER_API_KEY` | Step 2e |
| `GOOGLE_PROJECT_NUMBER` | Step 2f |

### 4b. Publish everything (one tap)
**Actions** tab → **Sign-in helper** → **Run workflow** → **Run workflow**.
It publishes the helper, then re-publishes the app with your Google codes (about 3 minutes in all).
Both runs should end with a green tick. Then open the app and tap **Sign in with Google**.

---

## Step 5 — Tell Claude

Say **"setup done"** (and anything that looked different). Don't paste any codes. Claude checks the runs and the helper's `/health` page; the secret codes stay in GitHub and Cloudflare.

---

## If something goes wrong

| Problem | Fix |
|---|---|
| Google asks for billing | Close it. Nothing here needs billing. |
| "Publish app" asks for verification | Only if a logo or a sensitive scope was added. Remove the logo / extra scope and try again. |
| Helper `/health` shows `"configured":false` | `GOOGLE_CLIENT_ID` variable or `GOOGLE_CLIENT_SECRET` secret is missing or misnamed → fix in step 4 and re-run the workflow. |
| Workflow says "Skipping publish" | One of the step-4 values is missing. |
| App still says Google sign-in is not set up | The app was published before the codes were added. Actions → **Publish website and app** → Run workflow. |
| Helper publish fails with "workers.dev subdomain" | Cloudflare → Workers & Pages → pick a workers.dev subdomain (step 3.2), then run it again. |
| A secret code was pasted somewhere public | Make a new one (Google: *Clients → your client → Add secret*, then delete the old; Cloudflare: *roll* the token) and update step 4. |

## Later (before public launch, optional)
- **Logo and verified app name** on Google's sign-in screen: Branding → add logo → submit for brand verification (free; a few days). Needs proof you own the website, done through Google Search Console.
- **Custom domain** (e.g. myaccount.my, ~RM50/year): update the addresses in steps 2c, 2d, 2e and `worker/wrangler.toml`.
