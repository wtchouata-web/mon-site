import pg from "pg";

export async function ensureDatabaseSchema(pool: pg.Pool): Promise<{ success: boolean; tablesCreated: string[]; error?: string }> {
  let client: pg.PoolClient | null = null;
  const createdTables: string[] = [];

  try {
    client = await pool.connect();
    console.log("[Rose Amour DB Auto-Migrate] Checking existing tables in PostgreSQL...");

    // Check existing tables first
    const existingTablesRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
    `);
    const existingTableNames = new Set(existingTablesRes.rows.map(r => r.table_name));

    const DDL_STATEMENTS: { name: string; sql: string }[] = [
      {
        name: "roles",
        sql: `CREATE TABLE IF NOT EXISTS "roles" (
          "id" SERIAL PRIMARY KEY,
          "name" TEXT NOT NULL UNIQUE,
          "description" TEXT,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "permissions",
        sql: `CREATE TABLE IF NOT EXISTS "permissions" (
          "id" SERIAL PRIMARY KEY,
          "name" TEXT NOT NULL UNIQUE,
          "description" TEXT,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "roles_permissions",
        sql: `CREATE TABLE IF NOT EXISTS "roles_permissions" (
          "role_id" INTEGER NOT NULL REFERENCES "roles"("id") ON DELETE CASCADE,
          "permission_id" INTEGER NOT NULL REFERENCES "permissions"("id") ON DELETE CASCADE,
          PRIMARY KEY ("role_id", "permission_id")
        );`
      },
      {
        name: "users",
        sql: `CREATE TABLE IF NOT EXISTS "users" (
          "id" TEXT PRIMARY KEY,
          "email" TEXT NOT NULL UNIQUE,
          "name" TEXT NOT NULL,
          "role" TEXT DEFAULT 'user' NOT NULL,
          "whatsapp_number" TEXT NOT NULL,
          "avatar_url" TEXT,
          "city" TEXT,
          "gender" TEXT,
          "password" TEXT,
          "is_verified" BOOLEAN DEFAULT false NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL,
          "updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "categories",
        sql: `CREATE TABLE IF NOT EXISTS "categories" (
          "id" SERIAL PRIMARY KEY,
          "name" TEXT NOT NULL UNIQUE,
          "description" TEXT,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "products",
        sql: `CREATE TABLE IF NOT EXISTS "products" (
          "id" TEXT PRIMARY KEY,
          "title" TEXT NOT NULL,
          "description" TEXT NOT NULL,
          "price" INTEGER NOT NULL,
          "category" TEXT NOT NULL,
          "seller_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "seller_name" TEXT NOT NULL,
          "seller_whatsapp" TEXT NOT NULL,
          "image_url" TEXT NOT NULL,
          "image_url2" TEXT,
          "is_boosted" BOOLEAN DEFAULT false NOT NULL,
          "boost_expiry" TIMESTAMP,
          "status" TEXT DEFAULT 'active' NOT NULL,
          "location" TEXT NOT NULL,
          "status_text" TEXT,
          "age" INTEGER,
          "verification_code" TEXT,
          "plan_type" TEXT,
          "payment_confirmed" BOOLEAN DEFAULT false NOT NULL,
          "city_group" TEXT,
          "views" INTEGER DEFAULT 0 NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL,
          "updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "favorites",
        sql: `CREATE TABLE IF NOT EXISTS "favorites" (
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "product_id" TEXT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL,
          PRIMARY KEY ("user_id", "product_id")
        );`
      },
      {
        name: "conversations",
        sql: `CREATE TABLE IF NOT EXISTS "conversations" (
          "id" TEXT PRIMARY KEY,
          "user_one_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "user_two_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL,
          "updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "messages",
        sql: `CREATE TABLE IF NOT EXISTS "messages" (
          "id" TEXT PRIMARY KEY,
          "conversation_id" TEXT REFERENCES "conversations"("id") ON DELETE CASCADE,
          "recipient_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "sender_id" TEXT REFERENCES "users"("id") ON DELETE CASCADE,
          "sender_name" TEXT NOT NULL,
          "content" TEXT NOT NULL,
          "is_read" BOOLEAN DEFAULT false NOT NULL,
          "type" TEXT DEFAULT 'general' NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "comments",
        sql: `CREATE TABLE IF NOT EXISTS "comments" (
          "id" TEXT PRIMARY KEY,
          "product_id" TEXT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
          "author_name" TEXT NOT NULL,
          "rating" INTEGER NOT NULL,
          "content" TEXT NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "sales",
        sql: `CREATE TABLE IF NOT EXISTS "sales" (
          "id" TEXT PRIMARY KEY,
          "product_id" TEXT REFERENCES "products"("id") ON DELETE SET NULL,
          "product_title" TEXT NOT NULL,
          "buyer_name" TEXT NOT NULL,
          "buyer_email" TEXT NOT NULL,
          "customer_name" TEXT,
          "customer_email" TEXT,
          "amount" INTEGER NOT NULL,
          "fee_type" TEXT NOT NULL,
          "payment_method" TEXT NOT NULL,
          "provider" TEXT,
          "status" TEXT DEFAULT 'completed' NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "orders",
        sql: `CREATE TABLE IF NOT EXISTS "orders" (
          "id" TEXT PRIMARY KEY,
          "user_id" TEXT REFERENCES "users"("id") ON DELETE CASCADE,
          "product_id" TEXT REFERENCES "products"("id") ON DELETE SET NULL,
          "product_title" TEXT,
          "total_amount" INTEGER NOT NULL,
          "status" TEXT DEFAULT 'pending' NOT NULL,
          "payment_method" TEXT,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL,
          "updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "payments",
        sql: `CREATE TABLE IF NOT EXISTS "payments" (
          "id" SERIAL PRIMARY KEY,
          "reference" TEXT NOT NULL UNIQUE,
          "external_reference" TEXT,
          "product_id" TEXT,
          "user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL,
          "amount" INTEGER NOT NULL,
          "currency" TEXT DEFAULT 'XAF' NOT NULL,
          "phone_number" TEXT,
          "payment_method" TEXT NOT NULL,
          "status" TEXT DEFAULT 'PENDING' NOT NULL,
          "plan_type" TEXT,
          "provider" TEXT DEFAULT 'mock' NOT NULL,
          "idempotency_key" TEXT,
          "raw_response" TEXT,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL,
          "updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "disputes",
        sql: `CREATE TABLE IF NOT EXISTS "disputes" (
          "id" TEXT PRIMARY KEY,
          "product_id" TEXT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
          "product_title" TEXT NOT NULL,
          "seller_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "seller_name" TEXT NOT NULL,
          "seller_whatsapp" TEXT,
          "complaint_user" TEXT NOT NULL,
          "reason" TEXT NOT NULL,
          "details" TEXT NOT NULL,
          "status" TEXT DEFAULT 'pending' NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "notifications",
        sql: `CREATE TABLE IF NOT EXISTS "notifications" (
          "id" SERIAL PRIMARY KEY,
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "title" TEXT NOT NULL,
          "content" TEXT NOT NULL,
          "is_read" BOOLEAN DEFAULT false NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "sessions",
        sql: `CREATE TABLE IF NOT EXISTS "sessions" (
          "id" SERIAL PRIMARY KEY,
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "token" TEXT NOT NULL UNIQUE,
          "device" TEXT,
          "ip_address" TEXT,
          "expires_at" TIMESTAMP NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "connection_logs",
        sql: `CREATE TABLE IF NOT EXISTS "connection_logs" (
          "id" TEXT PRIMARY KEY,
          "user_id" TEXT REFERENCES "users"("id") ON DELETE CASCADE,
          "user_name" TEXT NOT NULL,
          "user_email" TEXT NOT NULL,
          "login_time" TIMESTAMP DEFAULT NOW() NOT NULL,
          "ip_address" TEXT NOT NULL,
          "device" TEXT NOT NULL
        );`
      },
      {
        name: "whatsapp_click_logs",
        sql: `CREATE TABLE IF NOT EXISTS "whatsapp_click_logs" (
          "id" TEXT PRIMARY KEY,
          "product_id" TEXT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
          "product_title" TEXT NOT NULL,
          "hostess_name" TEXT NOT NULL,
          "hostess_whatsapp" TEXT NOT NULL,
          "visitor_ip" TEXT NOT NULL,
          "visitor_device" TEXT NOT NULL,
          "visitor_lang" TEXT NOT NULL,
          "visitor_username" TEXT,
          "message" TEXT NOT NULL,
          "timestamp" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "system_settings",
        sql: `CREATE TABLE IF NOT EXISTS "system_settings" (
          "key" TEXT PRIMARY KEY,
          "value" TEXT NOT NULL,
          "updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "payment_providers",
        sql: `CREATE TABLE IF NOT EXISTS "payment_providers" (
          "id" TEXT PRIMARY KEY,
          "name" TEXT NOT NULL,
          "is_active" BOOLEAN DEFAULT true NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "payment_methods",
        sql: `CREATE TABLE IF NOT EXISTS "payment_methods" (
          "id" SERIAL PRIMARY KEY,
          "provider_id" TEXT NOT NULL REFERENCES "payment_providers"("id") ON DELETE CASCADE,
          "name" TEXT NOT NULL,
          "is_active" BOOLEAN DEFAULT true NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "refunds",
        sql: `CREATE TABLE IF NOT EXISTS "refunds" (
          "id" TEXT PRIMARY KEY,
          "payment_id" INTEGER NOT NULL REFERENCES "payments"("id") ON DELETE CASCADE,
          "amount" INTEGER NOT NULL,
          "reason" TEXT NOT NULL,
          "status" TEXT DEFAULT 'PENDING' NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "payment_logs",
        sql: `CREATE TABLE IF NOT EXISTS "payment_logs" (
          "id" SERIAL PRIMARY KEY,
          "payment_id" INTEGER REFERENCES "payments"("id") ON DELETE SET NULL,
          "user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL,
          "ip_address" TEXT,
          "amount" INTEGER NOT NULL,
          "currency" TEXT DEFAULT 'XAF' NOT NULL,
          "provider" TEXT NOT NULL,
          "status" TEXT NOT NULL,
          "response_time_ms" INTEGER,
          "return_code" TEXT,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "webhooks",
        sql: `CREATE TABLE IF NOT EXISTS "webhooks" (
          "id" TEXT PRIMARY KEY,
          "provider" TEXT NOT NULL,
          "idempotency_key" TEXT NOT NULL UNIQUE,
          "payload" TEXT NOT NULL,
          "signature" TEXT,
          "status" TEXT DEFAULT 'PENDING' NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "subscriptions",
        sql: `CREATE TABLE IF NOT EXISTS "subscriptions" (
          "id" TEXT PRIMARY KEY,
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "plan_type" TEXT NOT NULL,
          "status" TEXT DEFAULT 'ACTIVE' NOT NULL,
          "start_date" TIMESTAMP NOT NULL,
          "end_date" TIMESTAMP NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "invoices",
        sql: `CREATE TABLE IF NOT EXISTS "invoices" (
          "id" TEXT PRIMARY KEY,
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "payment_id" INTEGER NOT NULL REFERENCES "payments"("id") ON DELETE CASCADE,
          "invoice_number" TEXT NOT NULL UNIQUE,
          "amount" INTEGER NOT NULL,
          "currency" TEXT DEFAULT 'XAF' NOT NULL,
          "status" TEXT DEFAULT 'UNPAID' NOT NULL,
          "metadata" TEXT,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "conversation_members",
        sql: `CREATE TABLE IF NOT EXISTS "conversation_members" (
          "id" SERIAL PRIMARY KEY,
          "conversation_id" TEXT NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "role" TEXT DEFAULT 'member' NOT NULL,
          "joined_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "message_status",
        sql: `CREATE TABLE IF NOT EXISTS "message_status" (
          "id" SERIAL PRIMARY KEY,
          "message_id" TEXT NOT NULL REFERENCES "messages"("id") ON DELETE CASCADE,
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "status" TEXT NOT NULL,
          "updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "message_attachments",
        sql: `CREATE TABLE IF NOT EXISTS "message_attachments" (
          "id" TEXT PRIMARY KEY,
          "message_id" TEXT NOT NULL REFERENCES "messages"("id") ON DELETE CASCADE,
          "file_url" TEXT NOT NULL,
          "file_type" TEXT NOT NULL,
          "file_name" TEXT NOT NULL,
          "file_size" INTEGER,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "presence",
        sql: `CREATE TABLE IF NOT EXISTS "presence" (
          "user_id" TEXT PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
          "status" TEXT DEFAULT 'offline' NOT NULL,
          "last_seen" TIMESTAMP DEFAULT NOW() NOT NULL,
          "custom_message" TEXT,
          "updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "notification_queue",
        sql: `CREATE TABLE IF NOT EXISTS "notification_queue" (
          "id" SERIAL PRIMARY KEY,
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "title" TEXT NOT NULL,
          "content" TEXT NOT NULL,
          "channel" TEXT NOT NULL,
          "status" TEXT DEFAULT 'pending' NOT NULL,
          "attempts" INTEGER DEFAULT 0 NOT NULL,
          "error_message" TEXT,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL,
          "updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "devices",
        sql: `CREATE TABLE IF NOT EXISTS "devices" (
          "id" TEXT PRIMARY KEY,
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "fcm_token" TEXT NOT NULL,
          "device_type" TEXT NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL,
          "updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "blocked_users",
        sql: `CREATE TABLE IF NOT EXISTS "blocked_users" (
          "id" SERIAL PRIMARY KEY,
          "blocker_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "blocked_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "friends",
        sql: `CREATE TABLE IF NOT EXISTS "friends" (
          "id" SERIAL PRIMARY KEY,
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "friend_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "status" TEXT DEFAULT 'pending' NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      },
      {
        name: "calls",
        sql: `CREATE TABLE IF NOT EXISTS "calls" (
          "id" TEXT PRIMARY KEY,
          "conversation_id" TEXT NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
          "caller_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "type" TEXT DEFAULT 'audio' NOT NULL,
          "status" TEXT DEFAULT 'ringing' NOT NULL,
          "channel_name" TEXT NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL,
          "ended_at" TIMESTAMP
        );`
      },
      {
        name: "call_logs",
        sql: `CREATE TABLE IF NOT EXISTS "call_logs" (
          "id" SERIAL PRIMARY KEY,
          "call_id" TEXT NOT NULL REFERENCES "calls"("id") ON DELETE CASCADE,
          "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "duration_seconds" INTEGER DEFAULT 0 NOT NULL,
          "status" TEXT NOT NULL,
          "created_at" TIMESTAMP DEFAULT NOW() NOT NULL
        );`
      }
    ];

    for (const item of DDL_STATEMENTS) {
      if (!existingTableNames.has(item.name)) {
        try {
          await client.query(item.sql);
          createdTables.push(item.name);
          console.log(`  ✅ Table '${item.name}' created or confirmed.`);
        } catch (tableErr: any) {
          console.warn(`  ⚠️ Could not create table '${item.name}': ${tableErr.message}`);
        }
      } else {
        createdTables.push(item.name);
      }
    }

    console.log(`[Rose Amour DB Auto-Migrate] Total active tables in database: ${createdTables.length}`);
    return { success: true, tablesCreated: createdTables };
  } catch (err: any) {
    console.warn("[Rose Amour DB Auto-Migrate Warning] Schema check completed with notices:", err.message);
    return { success: false, tablesCreated: [], error: err.message };
  } finally {
    if (client) {
      client.release();
    }
  }
}
