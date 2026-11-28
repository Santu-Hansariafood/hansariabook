import {
  getOrCreatePayslipTemplate,
  updatePayslipTemplate,
} from "../services/payslipTemplateService";

export const getPayslipTemplate = async (req, res) => {
  const template = await getOrCreatePayslipTemplate(req.user.tenantId);
  res.status(200).json({ success: true, data: template });
};

export const savePayslipTemplate = async (req, res) => {
  const template = await updatePayslipTemplate(
    req.user.tenantId,
    req.body,
    req.user.userId,
  );
  res.status(200).json({ success: true, data: template });
};
