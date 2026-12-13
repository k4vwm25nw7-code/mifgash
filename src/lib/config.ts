// Public client config. The anon key is meant to ship to browsers; RLS protects the data.
export const SUPABASE_URL = 'https://splafkvueovbfavyllfd.supabase.co';
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNwbGFma3Z1ZW92YmZhdnlsbGZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMDkwODgsImV4cCI6MjExMjU4NTA4OH0.4KUWCj0GqsMabgJ7o-cNZL9fj9M7IQ5V-ljNLa3OVFM';
// Where the web app is served; links shared from the native app point here.
export const PUBLIC_WEB_URL = 'https://k4vwm25nw7-code.github.io';
// Where users send privacy and account requests, shown on /privacy and /terms.
// Empty until the operator sets it; the pages then point to the app administrator.
export const CONTACT_EMAIL = '';
