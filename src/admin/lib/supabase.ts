import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as sharedClient } from '../../lib/supabase';
import type { Database } from './database.types';

// Un seul client Supabase pour tout le CRM : la gestion administrative partage la base et la session.
export const supabase = sharedClient as unknown as SupabaseClient<Database>;
