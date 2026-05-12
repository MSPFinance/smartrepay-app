import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://zajwlwzujhibhzvrriuj.supabase.co";

const supabaseKey =
  "sb_publishable_mc7-7l831RDNAA8qFcNPhQ_07T74lu3";

export const supabase = createClient(
  supabaseUrl,
  supabaseKey
);