import fs from "fs";
import { IS_DESKTOP_RUNTIME, OTP_LOG_PATH } from "../config/runtimePaths";

export type SmsDeliveryResult = {
  delivered: boolean;
  provider: "twilio" | "fast2sms" | "console";
  otpLogPath?: string;
};

const SMS_FETCH_TIMEOUT_MS = 15_000;

function normalizeE164Phone(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits;
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}

function normalizeTenDigitPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function logConsoleOtp(phone: string, otp: string, shopName: string) {
  const line = "=".repeat(58);
  const block = [
    line,
    `  [LOCAL OTP VERIFICATION] ADMIN REGISTRATION`,
    `  Timestamp : ${new Date().toISOString()}`,
    `  Shop      : ${shopName}`,
    `  Owner No. : ${phone}`,
    `  OTP Code  : ${otp}  (valid for 5 minutes)`,
    line,
  ].join("\n");
  console.log(`\n${block}\n`);
  try {
    fs.writeFileSync(OTP_LOG_PATH, `${block}\n`, "utf8");
  } catch {
    // Ignore file log failure if read-only
  }
}

export async function sendRegistrationOtpSms(
  phone: string,
  otp: string,
  shopName: string
): Promise<SmsDeliveryResult> {
  const configuredProvider = (process.env.SMS_PROVIDER || "").trim().toLowerCase();
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || "").trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || "").trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || "").trim();
  const fast2smsKey = (process.env.FAST2SMS_API_KEY || "").trim();
  const isDev = (process.env.NODE_ENV || "development") !== "production";
  const allowLocalFallback = isDev || IS_DESKTOP_RUNTIME;

  const messageText = `Your OTP for registering ${shopName} Admin account is ${otp}. Valid for 5 minutes. Do not share this code.`;

  const useTwilio =
    configuredProvider === "twilio" ||
    (!configuredProvider && Boolean(twilioSid && twilioToken && twilioFrom));

  const useFast2Sms =
    configuredProvider === "fast2sms" ||
    (!configuredProvider && !useTwilio && Boolean(fast2smsKey));

  if (useTwilio) {
    if (!twilioSid || !twilioToken || !twilioFrom) {
      if (allowLocalFallback) {
        console.warn("[SMS] Twilio selected but credentials missing; falling back to local OTP file.");
        logConsoleOtp(phone, otp, shopName);
        return { delivered: true, provider: "console", otpLogPath: OTP_LOG_PATH };
      }
      throw new Error("Twilio SMS credentials are not configured on the server.");
    }

    const toNumber = normalizeE164Phone(phone);
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      twilioSid
    )}/Messages.json`;
    const authHeader = Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64");
    const body = new URLSearchParams({
      To: toNumber,
      From: twilioFrom,
      Body: messageText,
    });

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
      signal: AbortSignal.timeout(SMS_FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(`Twilio SMS delivery failed (${response.status}): ${errText}`);
    }

    return { delivered: true, provider: "twilio" };
  }

  if (useFast2Sms) {
    if (!fast2smsKey) {
      if (allowLocalFallback) {
        console.warn("[SMS] Fast2SMS selected but FAST2SMS_API_KEY missing; falling back to local OTP file.");
        logConsoleOtp(phone, otp, shopName);
        return { delivered: true, provider: "console", otpLogPath: OTP_LOG_PATH };
      }
      throw new Error("FAST2SMS_API_KEY is not configured on the server.");
    }

    const numbers = normalizeTenDigitPhone(phone);
    const response = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: fast2smsKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        route: "q",
        message: messageText,
        language: "english",
        flash: 0,
        numbers,
      }),
      signal: AbortSignal.timeout(SMS_FETCH_TIMEOUT_MS),
    });

    const data: any = await response.json().catch(() => null);
    if (!response.ok || data?.return === false) {
      throw new Error(
        `Fast2SMS delivery failed: ${data?.message || response.statusText}`
      );
    }

    return { delivered: true, provider: "fast2sms" };
  }

  if (configuredProvider === "console" || allowLocalFallback) {
    logConsoleOtp(phone, otp, shopName);
    return { delivered: true, provider: "console", otpLogPath: OTP_LOG_PATH };
  }

  throw new Error(
    "No SMS provider configured. Set SMS_PROVIDER and provider API keys in config/.env."
  );
}
