import * as payrollImportService from "../services/payrollImportService";

const getPageNumber = (value, fallback, maximum) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0
    ? Math.min(parsed, maximum)
    : fallback;
};

export const listPayrollImportBatches = async (req, res) => {
  const page = getPageNumber(req.query.page, 1, 100000);
  const limit = getPageNumber(req.query.limit, 20, 100);
  const data = await payrollImportService.listPayrollImportBatches(
    req.user.tenantId,
    page,
    limit,
  );
  res.status(200).json({ success: true, data });
};

export const getPayrollImportBatch = async (req, res) => {
  const batch = await payrollImportService.getPayrollImportBatch(
    req.user.tenantId,
    req.params.id,
  );
  res.status(200).json({ success: true, data: batch });
};

export const createPayrollImportBatch = async (req, res) => {
  const { month, year, fileName, rows } = req.body;
  const batch = await payrollImportService.createPayrollImportBatch(
    req.user.tenantId,
    req.user.userId,
    month,
    year,
    fileName,
    rows,
  );
  res.status(201).json({ success: true, data: batch });
};

export const approvePayrollImportBatch = async (req, res) => {
  const data = await payrollImportService.approvePayrollImportBatch(
    req.user.tenantId,
    req.params.id,
    req.user.userId,
  );
  res.status(200).json({ success: true, data });
};

export const rejectPayrollImportBatch = async (req, res) => {
  const batch = await payrollImportService.rejectPayrollImportBatch(
    req.user.tenantId,
    req.params.id,
    req.user.userId,
  );
  res.status(200).json({ success: true, data: batch });
};
