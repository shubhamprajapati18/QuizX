const { createClient } = require('@supabase/supabase-js');
const path = require('path');
require('dotenv').config();
require('dotenv').config({ path: path.join(__dirname, '../.env') });
require('dotenv').config({ path: path.join(__dirname, '../../.env') });


const supabaseUrl = process.env.SUPABASE_URL || 'https://ctukkfgzyzkpghgjvpwl.supabase.co';
const supabaseKey = process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0dWtrZmd6eXprcGdoZ2p2cHdsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYyOTM1NDMsImV4cCI6MjEwMTg2OTU0M30.tUWHUYAm8cHViJCxqicMy0jg5xWT80VuTRteVl-AtoA';

if (!supabaseUrl || !supabaseKey) {
  console.warn('Warning: SUPABASE_URL or SUPABASE_KEY missing in environment variables.');
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false
  }
});

module.exports = supabase;
