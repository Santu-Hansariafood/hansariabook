import Employee from "../models/Employee";
import { sendEmail } from "./emailService";

const reportTimeZone = "Asia/Kolkata";

const getMonthAndDay = (date: Date) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: reportTimeZone,
    month: "2-digit",
    day: "2-digit",
  }).format(date);

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const sendTodayBirthdayNotifications = async () => {
  const employees = await Employee.find({
    isActive: true,
    status: "ACTIVE",
    dateOfBirth: { $type: "date" },
  })
    .select("tenantId name email dateOfBirth")
    .lean();
  const today = getMonthAndDay(new Date());
  const tenantEmployees = new Map<string, typeof employees>();

  for (const employee of employees) {
    const tenantId = employee.tenantId.toString();
    const coworkers = tenantEmployees.get(tenantId) || [];
    coworkers.push(employee);
    tenantEmployees.set(tenantId, coworkers);
  }

  let sent = 0;
  let failed = 0;
  for (const coworkers of tenantEmployees.values()) {
    const birthdays = coworkers
      .filter(
        (employee) =>
          employee.dateOfBirth &&
          getMonthAndDay(employee.dateOfBirth) === today,
      )
      .map((employee) => employee.name);
    if (birthdays.length === 0) continue;

    const plainNames = birthdays.map((name) => `- ${name}`).join("\n");
    const htmlNames = birthdays
      .map((name) => `<li>${escapeHtml(name)}</li>`)
      .join("");
    for (const recipient of coworkers.filter((employee) =>
      employee.email?.trim(),
    )) {
      try {
        await sendEmail({
          to: recipient.email.trim(),
          subject: "Team birthdays today - Hansaria Book",
          text: `Good morning ${recipient.name},\n\nToday we celebrate:\n${plainNames}\n\nWishing them a wonderful birthday!\n\nHansaria Book`,
          html: `<p>Good morning ${escapeHtml(recipient.name)},</p><p>Today we celebrate:</p><ul>${htmlNames}</ul><p>Wishing them a wonderful birthday!</p><p>Hansaria Book</p>`,
        });
        sent += 1;
      } catch (error) {
        failed += 1;
        console.error(
          `Unable to send the birthday announcement to employee ${recipient._id}:`,
          error,
        );
      }
    }
  }
  console.log(
    `Birthday announcement job completed: ${sent} email(s) sent, ${failed} failed.`,
  );
  return { sent, failed };
};
