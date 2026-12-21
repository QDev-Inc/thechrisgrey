import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { checkRateLimit, releaseRateLimit } from "lambda-shared/rateLimit";
import { readSecretString } from "lambda-shared/secrets";
import { extractResendApiKey } from "lambda-shared/resend";
import { SITE_ORIGIN } from "lambda-shared/sanityQueries";
import { createNewsletterConfirmationService } from "lambda-shared/newsletterConfirmation";
import { createContactConfirmationStore, sendContactConfirmationEmail } from "lambda-shared/contactConfirmation";
import { buildSubscribeNewsletterMcpTool } from "./tools/subscribeNewsletter.mjs";
import { buildSendContactMessageMcpTool } from "./tools/sendContactMessage.mjs";

/**
 * The MCP tools that act for a person (subscribe_newsletter,
 * send_contact_message), wired to DynamoDB, Secrets Manager and Resend. Each
 * is listed only when its configuration is present, so tools/list never
 * offers a tool that cannot work. Both write nothing final: they email a
 * confirmation link, and the person's own click completes the action.
 */

/** @param {NodeJS.ProcessEnv} env */
export function readActionToolsConfig(env) {
  return {
    rateLimitTable: env.CHAT_RATE_LIMIT_TABLE || "thechrisgrey-chat-ratelimit",
    resendSecretArn: env.RESEND_API_KEY_SECRET_ARN || "",
    from: env.RESEND_FROM_EMAIL || "",
    confirmationTable: env.NEWSLETTER_CONFIRMATION_TABLE || "",
    segments: {
      newsletter: env.RESEND_NEWSLETTER_SEGMENT_ID || "",
      blueprint: env.RESEND_BLUEPRINT_SEGMENT_ID || "",
    },
    contactConfirmUrl: /^https:\/\//.test(env.CONTACT_CONFIRM_URL || "") ? env.CONTACT_CONFIRM_URL || "" : "",
  };
}

/** @type {SecretsManagerClient | null} */
let defaultSecretsClient = null;
function secretsClientFor(/** @type {string} */ region) {
  defaultSecretsClient ??= new SecretsManagerClient({ region });
  return defaultSecretsClient;
}

/**
 * @param {{
 *   docClient: { send: (command: any) => Promise<any> },
 *   metrics?: { record: (name: string, value?: number, unit?: string) => void },
 *   requestId: string,
 *   env?: NodeJS.ProcessEnv,
 *   secretsClient?: { send: (command: any) => Promise<any> },
 *   fetchImpl?: typeof fetch,
 * }} deps
 */
export function buildActionMcpTools({
  docClient,
  metrics,
  requestId,
  env = process.env,
  secretsClient,
  fetchImpl = fetch,
}) {
  const config = readActionToolsConfig(env);
  if (!config.resendSecretArn || !config.from || !config.confirmationTable) return [];

  const secrets = /** @type {{ send: (command: any) => Promise<any> }} */ (
    secretsClient ?? secretsClientFor(env.AWS_REGION || "us-east-1")
  );
  const getApiKey = async () =>
    extractResendApiKey(await readSecretString(secrets, GetSecretValueCommand, config.resendSecretArn));

  /** @type {import("./tools/actionLimits.mjs").CheckLimit} */
  const checkLimit = ({ key, prefix, maxRequests, windowSeconds }) =>
    checkRateLimit(docClient, UpdateCommand, {
      table: config.rateLimitTable,
      ip: key,
      prefix,
      maxRequests,
      windowSeconds,
      requestId,
    });
  /** @type {import("./tools/actionLimits.mjs").ReleaseLimit} */
  const releaseLimit = ({ key, prefix, windowSeconds }) =>
    releaseRateLimit(docClient, UpdateCommand, {
      table: config.rateLimitTable,
      ip: key,
      prefix,
      windowSeconds,
      requestId,
    });

  const tools = [];

  if (config.segments.newsletter) {
    const newsletter = createNewsletterConfirmationService({
      client: docClient,
      commands: { PutCommand, UpdateCommand },
      table: config.confirmationTable,
      from: config.from,
      fetchImpl,
    });
    tools.push(
      buildSubscribeNewsletterMcpTool({
        checkLimit,
        releaseLimit,
        requestConfirmation: async ({ email, list }) => {
          const segmentId = config.segments[list];
          if (!segmentId) throw new Error(`segment_unconfigured_${list}`);
          await newsletter.request({
            apiKey: await getApiKey(),
            email,
            source: list,
            segmentId,
            origin: SITE_ORIGIN,
            via: "agent",
          });
        },
        metrics,
        requestId,
      }),
    );
  }

  if (config.contactConfirmUrl) {
    const contacts = createContactConfirmationStore({
      client: docClient,
      commands: { PutCommand },
      table: config.confirmationTable,
    });
    tools.push(
      buildSendContactMessageMcpTool({
        checkLimit,
        releaseLimit,
        requestConfirmation: async ({ contact, topic }) => {
          const apiKey = await getApiKey();
          const token = await contacts.create(contact);
          await sendContactConfirmationEmail({
            apiKey,
            from: config.from,
            to: contact.email,
            confirmUrl: config.contactConfirmUrl,
            token,
            topic,
            fetchImpl,
          });
        },
        metrics,
        requestId,
      }),
    );
  }

  return tools;
}
