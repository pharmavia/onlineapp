-- SQL Script to update the profiles table for contextual onboarding
-- Run this in your Supabase SQL Editor

-- 1. Ensure show_intro exists and default to true
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS show_intro BOOLEAN DEFAULT true;

-- 2. Add viewed_sections to track which parts of the app the user has seen
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS viewed_sections TEXT[] DEFAULT '{}';

-- 3. Update existing users to have empty viewed sections if null
UPDATE profiles SET viewed_sections = '{}' WHERE viewed_sections IS NULL;
UPDATE profiles SET show_intro = true WHERE show_intro IS NULL;
