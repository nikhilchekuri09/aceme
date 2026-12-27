# AceME (Expo, web + mobile)

## Put it online (Vercel, free)
1. Create a free GitHub repo and upload everything in this folder (not node_modules or dist).
2. Go to vercel.com, sign in with GitHub, Add New Project, pick the repo, Deploy.
   The build settings come from vercel.json.
3. In Vercel: Project > Settings > Environment Variables, add
   ANTHROPIC_API_KEY = a NEW key from console.anthropic.com (revoke the one you pasted in chat).
   Then Deployments > Redeploy.
4. Open the URL Vercel gives you. That's your link for bio.

Without step 3 everything works except the AI coach.

## Real accounts (optional)
Out of the box, accounts live only in each visitor's own browser. For accounts that
work on any device, create a Supabase project, run:

    create table user_data (user_id uuid references auth.users primary key, name text, matches jsonb default '[]', profile jsonb default '{}', updated_at timestamptz default now());
    alter table user_data enable row level security;
    create policy "own data" on user_data for all using (auth.uid() = user_id);

Turn off Authentication > Providers > Email > Confirm email, then add
EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in Vercel and redeploy.

## Run locally
    npm install
    npx expo start --web
(The AI coach needs the Vercel function, so locally it will say it's unavailable.)
