# Instructions to Complete Authentication Setup

## 1. Update app.json scheme

In your `app.json`, change line 8 from:
```json
"scheme": "myapp",
```
to:
```json
"scheme": "rork",
```

## 2. Run the database setup

1. Go to your Supabase dashboard: https://supabase.com/dashboard/project/utasetfxiqcrnwyfforx
2. Go to **SQL Editor**
3. Copy and paste the entire contents of `supabase-setup.sql` 
4. Click **Run** to execute the SQL

## 3. Configure Supabase Auth URLs (final domain)

In your Supabase dashboard:

1. Go to **Authentication → URL Configuration**
2. Set **Site URL** to: `https://everreach.app`
3. Add these **Redirect URLs** (one per line):
   ```
   https://everreach.app/auth/callback
   rork://auth/callback
   http://localhost:3000/auth/callback
   ```

## 4. Test the authentication

1. Restart your Expo development server: `npx expo start -c`
2. Open your app
3. Try signing in with email (magic link) - this should work immediately
4. For Google/Apple OAuth, you'll need to configure those providers in Supabase

## 5. Configure Google OAuth (optional)

If you want Google sign-in:

1. In Supabase dashboard: **Authentication → Providers → Google**
2. Enable Google provider
3. Add your Google OAuth credentials:
   - **Client ID**: `993511578186-rfvbbb0mg799mh50had44fmd91rohpco.apps.googleusercontent.com`
   - **Client Secret**: (from Google Cloud Console)

> Note: Do not commit secrets to the repo. Store them only in Supabase and/or your secret manager.

### Google OAuth redirect URI (if configuring a Web OAuth client directly in Google)
If you configure a Web OAuth client in Google Cloud Console (instead of letting Supabase act as the client), add this redirect URI in Google:

```
https://lnstgqfyrerzfwcswcbz.supabase.co/auth/v1/callback
```

This is the Supabase project callback endpoint.

## 6. Finalize and test

After signing in, your app should automatically:
- Create a workspace for the user
- Allow access to the sample people data
- Show the dashboard with relationship health metrics

### Final checks (Supabase)

1. Authentication → Providers → Google: Double‑check the Client ID and Client Secret are saved and the provider is enabled.
2. Authentication → URL Configuration: Confirm Site URL is `https://everreach.app` and Redirect URLs include:
   - `https://everreach.app/auth/callback`
   - `rork://auth/callback`
   - `http://localhost:3000/auth/callback`

### Troubleshooting

- If you see "No base url found" error, make sure `EXPO_PUBLIC_RORK_API_BASE_URL=http://localhost:3000` is in your `.env`
- If authentication doesn't work, check the Expo logs for any error messages
- If data doesn't load, check that the database setup completed successfully

## 7. Configure Sign in with Apple (optional)

If you want Apple sign‑in via Supabase:

1. Apple Developer
   - Create or confirm your iOS App ID (bundle ID), and enable "Sign in with Apple" on it.
   - Create a Services ID for web OAuth (e.g., `com.everreach.web`). This is the Client ID.
   - In the Services ID configuration, add the Return URL:
     - `https://<your-supabase-project-ref>.supabase.co/auth/v1/callback`
     - If your project ref is `utasetfxiqcrnwyfforx`, use:
       - `https://utasetfxiqcrnwyfforx.supabase.co/auth/v1/callback`
   - Generate an Apple private key with Sign in with Apple capability and note:
     - Team ID (from Apple Developer account)
     - Key ID (e.g., `M99WN9MW26`)
     - The `.p8` key file contents

2. Supabase dashboard → Authentication → Providers → Apple
   - Enable Apple provider
   - Fill in:
     - Services ID (Client ID)
     - Team ID
     - Key ID
     - Private Key (paste the `.p8` contents)

3. Supabase → Authentication → URL Configuration
   - Ensure Site URL is `https://everreach.app`
   - Ensure Redirect URLs include:
     - `https://everreach.app/auth/callback`
     - `rork://auth/callback`
     - `http://localhost:3000/auth/callback`

4. App usage
   - Web: call `supabase.auth.signInWithOAuth({ provider: 'apple', options: { redirectTo: 'https://everreach.app/auth/callback' } })` from your frontend.
   - Mobile: use your app scheme (`rork://auth/callback`) with the Supabase Expo helper or deep‑link handling per platform.