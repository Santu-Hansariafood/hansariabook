import { getUpcomingBirthdays } from "../services/upcomingBirthdayService";

export const listUpcomingBirthdays = async (req, res) => {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    throw {
      statusCode: 403,
      message: "A workspace is required to view upcoming birthdays",
    };
  }
  const items = await getUpcomingBirthdays(tenantId);
  res.json({ success: true, data: { items } });
};
