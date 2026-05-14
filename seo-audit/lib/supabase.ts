import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ooxdtzkhzpzppiggjylk.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9veGR0emtoenB6cHBpZ2dqeWxrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc5MzI3MDAsImV4cCI6MjA5MzUwODcwMH0.adqdVQJyVp-QDJGeUi5uj22EJzXlw7h0NKpNjm-xqBA';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
