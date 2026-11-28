import nodemailer, { type SendMailOptions, type Transporter } from "nodemailer";

let transporter: Transporter | null = null;

const getMailConfiguration = () => {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM } =
    process.env;
  const port = Number(SMTP_PORT);
  if (
    !SMTP_HOST ||
    !SMTP_PORT ||
    !SMTP_USER ||
    !SMTP_PASSWORD ||
    !MAIL_FROM ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    return null;
  }
  return {
    host: SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === "true",
    user: SMTP_USER,
    password: SMTP_PASSWORD,
    from: MAIL_FROM,
  };
};

export const isEmailConfigured = () => Boolean(getMailConfiguration());

export const sendEmail = async (message: Omit<SendMailOptions, "from">) => {
  const configuration = getMailConfiguration();
  if (!configuration) {
    throw new Error(
      "SMTP is not configured; set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, and MAIL_FROM",
    );
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: configuration.host,
      port: configuration.port,
      secure: configuration.secure,
      auth: { user: configuration.user, pass: configuration.password },
    });
  }
  return transporter.sendMail({ ...message, from: configuration.from });
};
