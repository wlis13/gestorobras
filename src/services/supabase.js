import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://qrblxhkdabhhoobntghz.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFyYmx4aGtkYWJoaG9vYm50Z2h6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcxMzU3NzQsImV4cCI6MjA5MjcxMTc3NH0.XM8_4zH7b0fsuzkiKiEXmFCBRp4umRJniLemxeUn5bQ'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
