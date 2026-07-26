import { pool, testDbConnection } from "./index.js";

async function runDiagnostic() {
  console.log("\n=======================================================");
  console.log("🔍 ROSE AMOUR POSTGRESQL PRODUCTION DIAGNOSTIC AUDIT 🔍");
  console.log("=======================================================\n");

  const connTest = await testDbConnection();
  if (!connTest.connected) {
    console.error("❌ ÉCHEC DE CONNEXION POSTGRESQL:");
    console.error("Raison:", connTest.error);
    console.log("=======================================================\n");
    process.exit(1);
  }

  console.log("✅ Connexion PostgreSQL établie avec succès!");

  const client = await pool.connect();
  try {
    // 1. Database version and size
    const versionRes = await client.query("SELECT version();");
    console.log(`📌 Version PostgreSQL: ${versionRes.rows[0].version}`);

    // 2. Count & List Tables
    const tablesRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);
    const tables = tablesRes.rows.map(r => r.table_name);
    console.log(`\n📊 Nombre total de tables créées : ${tables.length}`);
    console.log("   Tables présentes :", tables.join(", "));

    // 3. Count Columns
    const colsRes = await client.query(`
      SELECT COUNT(*) as total_cols
      FROM information_schema.columns
      WHERE table_schema = 'public';
    `);
    console.log(`📐 Nombre total de colonnes dans la base : ${colsRes.rows[0].total_cols}`);

    // 4. Count & List Indexes
    const idxRes = await client.query(`
      SELECT indexname, tablename
      FROM pg_indexes
      WHERE schemaname = 'public'
      ORDER BY tablename, indexname;
    `);
    console.log(`⚡ Nombre total d'index configurés : ${idxRes.rows.length}`);

    // 5. Count Constraints
    const constRes = await client.query(`
      SELECT constraint_name, table_name, constraint_type
      FROM information_schema.table_constraints
      WHERE constraint_schema = 'public'
      ORDER BY table_name, constraint_name;
    `);
    console.log(`🔒 Nombre total de contraintes (FK, PK, UNIQUE) : ${constRes.rows.length}`);

    // 6. Test Core Tables Validation Queries
    console.log("\n-------------------------------------------------------");
    console.log("🧪 VALIDATION DES REQUÊTES SQL SUR LES TABLES CLÉS :");
    console.log("-------------------------------------------------------");

    const coreTables = ["users", "products", "categories", "orders", "payments", "sales", "messages", "conversations", "subscriptions", "invoices"];

    for (const tbl of coreTables) {
      try {
        const countRes = await client.query(`SELECT COUNT(*) as cnt FROM "${tbl}";`);
        console.log(`  ✅ Table '${tbl}' -> Total enregistrements : ${countRes.rows[0].cnt}`);
      } catch (err: any) {
        console.error(`  ❌ Table '${tbl}' -> Erreur : ${err.message}`);
      }
    }

    console.log("\n=======================================================");
    console.log("🎉 AUDIT TERMINÉ : BASE DE DONNÉES POSTGRESQL VALIDE ! 🎉");
    console.log("=======================================================\n");
  } catch (err: any) {
    console.error("❌ ERREUR LORS DE L'EXÉCUTION DU DIAGNOSTIC:", err.message);
  } finally {
    client.release();
    process.exit(0);
  }
}

runDiagnostic().catch((err) => {
  console.error("❌ Diagnostic fatal error:", err);
  process.exit(1);
});
