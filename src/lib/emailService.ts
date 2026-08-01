import nodemailer from "nodemailer";
import jwt from "jsonwebtoken";

export interface EmailLogStep {
  timestamp: string;
  step: string;
  status: "INFO" | "SUCCESS" | "ERROR";
  details: string;
}

export interface EmailSendResult {
  success: boolean;
  messageId?: string;
  response?: string;
  token?: string;
  activationUrl?: string;
  logs: EmailLogStep[];
  error?: string;
  fullError?: any;
}

/**
 * Returns configured SMTP options from environment or default Brevo relay settings.
 */
export function getSmtpConfig() {
  const host = process.env.SMTP_HOST || "smtp-relay.brevo.com";
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER || "";
  const pass = process.env.SMTP_PASS || "";
  
  // Format clean From address to avoid spam triggers
  let from = process.env.SMTP_FROM || "";
  if (!from) {
    if (user && user.includes("@")) {
      from = `"Rose Amour" <${user}>`;
    } else {
      from = `"Rose Amour" <noreply@rose-amour.cm>`;
    }
  } else if (!from.includes("<") && from.includes("@")) {
    from = `"Rose Amour" <${from}>`;
  }

  return { host, port, user, pass, from };
}

/**
 * Creates Nodemailer Transporter
 */
export function createSmtpTransporter() {
  const config = getSmtpConfig();
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465, // True for 465, false for 587/25
    auth: config.user && config.pass ? {
      user: config.user,
      pass: config.pass
    } : undefined,
    tls: {
      rejectUnauthorized: false
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  });
}

/**
 * Determine production domain for activation links
 */
export function getBaseUrl(requestOrigin?: string): string {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/$/, "");
  }
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL.replace(/\/$/, "");
  }
  if (requestOrigin && requestOrigin.startsWith("http")) {
    return requestOrigin.replace(/\/$/, "");
  }
  return "https://rose-amour.cm";
}

/**
 * Generate a 24h JWT activation token
 */
export function generateActivationToken(userId: string, email: string): string {
  const secret = process.env.JWT_SECRET || "fallback_secret_key_for_rose_amour_2026";
  return jwt.sign(
    { userId, email, purpose: "account_activation" },
    secret,
    { expiresIn: "24h" }
  );
}

/**
 * Verify JWT activation token
 */
export function verifyActivationToken(token: string): { userId: string; email: string } {
  const secret = process.env.JWT_SECRET || "fallback_secret_key_for_rose_amour_2026";
  const decoded = jwt.verify(token, secret) as any;
  if (!decoded || decoded.purpose !== "account_activation" || !decoded.userId || !decoded.email) {
    throw new Error("Token d'activation invalide ou expiré.");
  }
  return { userId: decoded.userId, email: decoded.email };
}

/**
 * Verify SMTP connection
 */
export async function verifySmtpConnection(): Promise<{ success: boolean; details: string; error?: string }> {
  const config = getSmtpConfig();
  if (!config.user || !config.pass) {
    return {
      success: false,
      details: "Configuration SMTP incomplète",
      error: "Variables SMTP_USER et/ou SMTP_PASS manquantes."
    };
  }

  const transporter = createSmtpTransporter();
  try {
    await transporter.verify();
    return {
      success: true,
      details: `Connexion SMTP réussie vers ${config.host}:${config.port} (${config.user})`
    };
  } catch (err: any) {
    return {
      success: false,
      details: `Échec de connexion SMTP à ${config.host}:${config.port}`,
      error: err.message || String(err)
    };
  }
}

/**
 * Build HTML Template for Account Activation
 */
export function buildActivationEmailHtml(name: string, activationUrl: string): string {
  return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Activation de votre compte Rose Amour</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #fdf2f8; color: #1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #fdf2f8; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" max-width="600" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(190, 18, 60, 0.1); border: 1px solid #fbcfe8;">
          
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #be123c 0%, #881337 100%); padding: 35px 30px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 800; letter-spacing: 1px;">🌹 ROSE AMOUR</h1>
              <p style="color: #fecdd3; margin: 8px 0 0 0; font-size: 14px; text-transform: uppercase; letter-spacing: 2px;">Plateforme Exclusive & Boutique</p>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 40px 35px;">
              <h2 style="color: #881337; margin-top: 0; font-size: 22px; font-weight: 700;">Bienvenue, ${name} !</h2>
              <p style="font-size: 16px; line-height: 1.6; color: #4b5563; margin-bottom: 24px;">
                Merci de votre inscription sur <strong>Rose Amour</strong>. Pour finaliser votre compte et accéder à tous nos services en toute sécurité, veuillez confirmer votre adresse e-mail.
              </p>

              <!-- CTA Button -->
              <div style="text-align: center; margin: 35px 0;">
                <a href="${activationUrl}" target="_blank" style="background-color: #be123c; color: #ffffff; padding: 16px 36px; text-decoration: none; border-radius: 50px; font-weight: bold; font-size: 16px; display: inline-block; box-shadow: 0 4px 12px rgba(190, 18, 60, 0.3); transition: all 0.3s ease;">
                  Activer mon compte
                </a>
              </div>

              <!-- Direct Link Fallback -->
              <div style="background-color: #fff1f2; border-left: 4px solid #be123c; padding: 16px; border-radius: 8px; margin-top: 30px;">
                <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 600; color: #9f1239;">
                  Le bouton ne fonctionne pas ? Copiez et collez ce lien dans votre navigateur :
                </p>
                <p style="margin: 0; font-size: 12px; word-break: break-all; color: #be123c;">
                  <a href="${activationUrl}" style="color: #be123c; text-decoration: underline;">${activationUrl}</a>
                </p>
              </div>

              <p style="font-size: 13px; color: #9ca3af; margin-top: 30px; line-height: 1.5;">
                ⏰ Ce lien d'activation est valide pendant <strong>24 heures</strong>. Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail en toute sécurité.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #fff1f2; padding: 20px 35px; text-align: center; border-top: 1px solid #fbcfe8;">
              <p style="margin: 0; font-size: 12px; color: #9f1239; font-weight: 500;">
                © Rose Amour - Tous droits réservés.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

/**
 * Send Account Activation Email with step-by-step logging
 */
export async function sendActivationEmail(params: {
  userId: string;
  email: string;
  name: string;
  requestOrigin?: string;
}): Promise<EmailSendResult> {
  const logs: EmailLogStep[] = [];

  const addLog = (step: string, status: "INFO" | "SUCCESS" | "ERROR", details: string) => {
    const entry: EmailLogStep = {
      timestamp: new Date().toISOString(),
      step,
      status,
      details
    };
    logs.push(entry);
    console.log(`[ROSE AMOUR EMAIL LOG] [${status}] [${step}] ${details}`);
  };

  try {
    // Log Step 1: Registration initiation
    addLog("1_SIGNUP_START", "INFO", `[Début Inscription] Initialisation de la procédure d'activation pour ${params.email} (ID: ${params.userId})`);

    // Log Step 2: Token Generation
    addLog("2_TOKEN_GENERATION", "INFO", "Génération du token JWT d'activation (durée de validité : 24h)...");
    const token = generateActivationToken(params.userId, params.email);
    const baseUrl = getBaseUrl(params.requestOrigin);
    const activationUrl = `${baseUrl}/api/public/activate-account?token=${encodeURIComponent(token)}`;
    addLog("2_TOKEN_GENERATION", "SUCCESS", `Token généré avec succès. URL d'activation : ${activationUrl}`);

    // Log Step 3: Read SMTP Config
    const config = getSmtpConfig();
    addLog("3_SMTP_CONFIG", "INFO", `Chargement des variables d'environnement SMTP -> Hôte=${config.host}, Port=${config.port}, User=${config.user ? config.user : "NON_CONFIGURÉ"}, From=${config.from}`);

    if (!config.user || !config.pass) {
      const authErr = new Error("Authentification SMTP requise : Les variables d'environnement SMTP_USER et/ou SMTP_PASS ne sont pas renseignées dans process.env. Brevo exige des identifiants SMTP (ex: xsmtpsib-...) pour authentifier les envois.");
      addLog("3_SMTP_CONFIG", "ERROR", authErr.message);
      throw authErr;
    }

    // Log Step 4: Transporter initialization & Verification
    addLog("4_SMTP_CONNECTION", "INFO", `Début de l'envoi SMTP - Connexion au serveur ${config.host}:${config.port}...`);
    const transporter = createSmtpTransporter();

    let isVerified = false;
    try {
      await transporter.verify();
      isVerified = true;
      addLog("4_SMTP_CONNECTION", "SUCCESS", `Connexion SMTP établie et authentifiée avec succès auprès de ${config.host}:${config.port}`);
    } catch (smtpVerifyErr: any) {
      const verifyStack = smtpVerifyErr?.stack || String(smtpVerifyErr);
      addLog("4_SMTP_CONNECTION", "ERROR", `ÉCHEC de la poignée de main transporter.verify() : ${smtpVerifyErr?.message}\nStack Trace:\n${verifyStack}`);
      throw new Error(`Échec de connexion au serveur SMTP (${config.host}:${config.port}) : ${smtpVerifyErr?.message || String(smtpVerifyErr)}`);
    }

    if (!isVerified) {
      throw new Error("transporter.verify() a retourné false. Annulation de l'envoi.");
    }

    // Log Step 5: Pre-send Mail Log (Requirement 6 & 8)
    const htmlBody = buildActivationEmailHtml(params.name, activationUrl);
    const subject = "🌹 Rose Amour - Activer votre compte";
    const mailOptions = {
      from: config.from,
      to: params.email,
      subject: subject,
      html: htmlBody,
      text: `Bienvenue sur Rose Amour, ${params.name}!\n\nVeuillez activer votre compte en cliquant sur le lien suivant :\n${activationUrl}\n\nCe lien est valide 24 heures.`
    };

    addLog("5_PRE_SEND_MAIL", "INFO", `[AVANT sendMail()] Préparation de l'envoi -> Destinataire: "${params.email}", Expéditeur: "${config.from}", Sujet: "${subject}"`);

    // Execution of Nodemailer sendMail (Requirement 5, 6, 7, 8)
    const info = await transporter.sendMail(mailOptions);

    // Log Step 6: Post-send Mail Log (Requirement 7 & 8)
    addLog("6_POST_SEND_MAIL", "SUCCESS", `[APRÈS sendMail()] Envoi SMTP réussi avec succès ! Destinataire: "${params.email}", ID du message retourné par Brevo: "${info.messageId}", Réponse serveur: "${info.response}"`);

    return {
      success: true,
      messageId: info.messageId,
      response: info.response,
      token,
      activationUrl,
      logs
    };
  } catch (error: any) {
    const fullStack = error?.stack || String(error);
    addLog("SMTP_ERROR_COMPLETE", "ERROR", `[ERREUR SMTP COMPLÈTE] Exception levée lors du flux d'envoi d'e-mail :\n${fullStack}`);
    
    return {
      success: false,
      logs,
      error: error?.message || "Erreur lors de l'envoi de l'e-mail d'activation",
      fullError: fullStack
    };
  }
}

/**
 * Send a Test Email on demand
 */
export async function sendTestEmail(toEmail: string, requestOrigin?: string): Promise<EmailSendResult> {
  const logs: EmailLogStep[] = [];

  const addLog = (step: string, status: "INFO" | "SUCCESS" | "ERROR", details: string) => {
    const entry: EmailLogStep = {
      timestamp: new Date().toISOString(),
      step,
      status,
      details
    };
    logs.push(entry);
    console.log(`[ROSE AMOUR TEST EMAIL LOG] [${status}] [${step}] ${details}`);
  };

  try {
    addLog("1_TEST_INIT", "INFO", `[Test SMTP] Initialisation du test d'envoi d'e-mail vers : ${toEmail}`);
    const config = getSmtpConfig();
    addLog("2_SMTP_CONFIG", "INFO", `Lecture des variables SMTP -> Hôte: ${config.host}, Port: ${config.port}, User: ${config.user || "NON_CONFIGURÉ"}, From: ${config.from}`);

    if (!config.user || !config.pass) {
      const authErr = new Error("Authentification SMTP requise : Les variables d'environnement SMTP_USER et/ou SMTP_PASS ne sont pas renseignées dans process.env. Brevo exige des identifiants SMTP (ex: xsmtpsib-...) pour authentifier les envois.");
      addLog("2_SMTP_CONFIG", "ERROR", authErr.message);
      throw authErr;
    }

    addLog("3_SMTP_VERIFY", "INFO", `Début de l'envoi SMTP - Vérification transporter.verify() auprès de ${config.host}:${config.port}...`);
    const transporter = createSmtpTransporter();

    let isVerified = false;
    try {
      await transporter.verify();
      isVerified = true;
      addLog("3_SMTP_VERIFY", "SUCCESS", "Connexion et poignée de main SMTP réussies !");
    } catch (verifyErr: any) {
      const verifyStack = verifyErr?.stack || String(verifyErr);
      addLog("3_SMTP_VERIFY", "ERROR", `ÉCHEC transporter.verify() : ${verifyErr.message}\nStack Trace:\n${verifyStack}`);
      throw new Error(`Échec de la poignée de main SMTP (${config.host}:${config.port}) : ${verifyErr.message}`);
    }

    if (!isVerified) {
      throw new Error("transporter.verify() a échoué. Annulation de l'envoi.");
    }

    const baseUrl = getBaseUrl(requestOrigin);
    const subject = "🧪 Rose Amour - E-mail de Test Diagnostic SMTP";
    const mailOptions = {
      from: config.from,
      to: toEmail,
      subject: subject,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #fdf2f8; color: #1f2937;">
          <div style="max-width: 600px; margin: 0 auto; background: #ffffff; padding: 30px; border-radius: 12px; border: 1px solid #fbcfe8;">
            <h2 style="color: #be123c;">🧪 Test SMTP Réussi - Rose Amour</h2>
            <p>Ce message confirme que la configuration SMTP de votre plateforme <strong>Rose Amour</strong> fonctionne parfaitement.</p>
            <ul>
              <li><strong>Serveur SMTP :</strong> ${config.host}:${config.port}</li>
              <li><strong>Utilisateur :</strong> ${config.user || "Non spécifié"}</li>
              <li><strong>Expéditeur :</strong> ${config.from}</li>
              <li><strong>Domaine Application :</strong> ${baseUrl}</li>
              <li><strong>Date & Heure :</strong> ${new Date().toLocaleString('fr-FR')}</li>
            </ul>
            <p style="color: #059669; font-weight: bold;">✅ Tous les paramètres sont opérationnels.</p>
          </div>
        </div>
      `,
      text: `Test SMTP Réussi pour Rose Amour.\nServeur: ${config.host}:${config.port}\nDate: ${new Date().toISOString()}`
    };

    addLog("4_PRE_SEND_MAIL", "INFO", `[AVANT sendMail()] Exécution du transporteur -> Destinataire: "${toEmail}", Expéditeur: "${config.from}", Sujet: "${subject}"`);

    const info = await transporter.sendMail(mailOptions);

    addLog("5_POST_SEND_MAIL", "SUCCESS", `[APRÈS sendMail()] E-mail de test délivré avec succès ! ID du message retourné par Brevo: "${info.messageId}", Réponse: "${info.response}"`);

    return {
      success: true,
      messageId: info.messageId,
      response: info.response,
      logs
    };
  } catch (err: any) {
    const fullErrorMessage = err?.stack || String(err);
    addLog("5_ERROR", "ERROR", `[ERREUR SMTP COMPLÈTE] Échec d'envoi de l'e-mail de test :\n${fullErrorMessage}`);
    return {
      success: false,
      logs,
      error: err?.message || "Échec d'envoi de l'e-mail de test",
      fullError: fullErrorMessage
    };
  }
}
