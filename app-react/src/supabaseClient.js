import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ddqozkqmtubesukrckws.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRkcW96a3FtdHViZXN1a3Jja3dzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODcwNDU3MjcsImV4cCI6MjEwMjYyMTcyN30.3vFU5WNndueIzx_1EEzV864am5nObUx417jMzSyG6iQ';

export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey);
