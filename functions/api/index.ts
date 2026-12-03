/* =====================================================================
   api/index.ts · Supabase Edge Function 入口（干净到只剩一行）
   ---------------------------------------------------------------------
   部署：
     supabase functions deploy api --no-verify-jwt
   必须带 --no-verify-jwt：token 是我们自签的，Supabase 网关不认识。

   环境变量（supabase secrets set --env-file .env.local）：
     SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / AUTH_SECRET / IP_SALT
     CARD_BASE_URL（可选）/ ALLOWED_ORIGINS（上线必填）
   ===================================================================== */

import { handleFetch } from './handler.ts';

declare const Deno: any;

Deno.serve(handleFetch);
