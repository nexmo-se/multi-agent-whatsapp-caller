import dotenv from 'dotenv';

dotenv.config();

const required = (name) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

export const config = {
  applicationId:
    process.env.API_APPLICATION_ID ||
    process.env.VONAGE_APPLICATION_ID ||
    required('VONAGE_APPLICATION_ID'),
  privateKey: (
    process.env.VCR_PRIVATE_KEY ||
    process.env.PRIVATE_KEY ||
    required('VONAGE_PRIVATE_KEY')
  ).replace(/\\n/g, '\n'),
  whatsappFrom: required('WHATSAPP_FROM'),
  dashboardPassword: required('DASHBOARD_PASSWORD'),
  agentPassword: required('AGENT_PASSWORD'),
  sessionSecret: required('SESSION_SECRET'),
  publicBaseUrl: process.env.VCR_INSTANCE_PUBLIC_URL || process.env.PUBLIC_URL,
  port: Number(process.env.NERU_APP_PORT || process.env.PORT || 8080)
};

export function publicUrl(path = '') {
  const base = config.publicBaseUrl || '';
  const normalizedBase = base.endsWith('/') ? base.slice(0, -1) : base;
  const normalizedPath = path.startsWith('/') ? path.slice(1) : path;
  return `${normalizedBase}/${normalizedPath}`;
}
