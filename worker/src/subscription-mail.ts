import type { SendMail } from './contracts/post-mail';

export interface SubscriptionMailEnv {
  QQ_SMTP_AUTH_CODE?: string;
}

const from = 're11.zhou@qq.com';

export function subscriptionSender(env: SubscriptionMailEnv): SendMail | undefined {
  const password = env.QQ_SMTP_AUTH_CODE;
  if (!password) return undefined;
  return async ({ email, subject, text, key }) => {
    const { WorkerMailer, LogLevel } = await import('worker-mailer');
    const mailer = await WorkerMailer.connect({
      host: 'smtp.qq.com', port: 465, secure: true,
      credentials: { username: from, password }, authType: 'login',
      logLevel: LogLevel.NONE, socketTimeoutMs: 7000, responseTimeoutMs: 7000,
    });
    try {
      await mailer.send({
        from: { name: 'Haoo', email: from }, to: email, subject, text,
        headers: { 'Message-ID': '<' + (key ?? crypto.randomUUID()) + '@haoo.dpdns.org>' },
      });
    } finally {
      await mailer.close().catch(() => undefined);
    }
  };
}
