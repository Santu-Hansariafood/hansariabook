import type { MonthlyAttendanceRow } from "../services/attendanceService";

const formatTime = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date(value))
    : "";

export const downloadMonthlyAttendanceWorkbook = async (
  rows: MonthlyAttendanceRow[],
  month: number,
  year: number,
) => {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Hansaria Book";
  workbook.subject = "Monthly attendance register";
  const sheet = workbook.addWorksheet("Attendance");
  sheet.columns = [
    { header: "Employee Name", key: "employeeName", width: 28 },
    { header: "Employee Code", key: "employeeCode", width: 18 },
    { header: "Date", key: "date", width: 14 },
    { header: "In Time", key: "punchInTime", width: 14 },
    { header: "Out Time", key: "punchOutTime", width: 14 },
    { header: "Status", key: "status", width: 18 },
    { header: "Fine (INR)", key: "fineAmount", width: 16 },
    { header: "Overtime (Hours)", key: "overtimeHours", width: 19 },
    { header: "Leave", key: "leave", width: 22 },
  ];
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(rows.length + 1, 2), column: 9 },
  };
  sheet.getRow(1).height = 26;
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F2942" },
  };
  sheet.getColumn(2).numFmt = "@";
  sheet.getColumn(7).numFmt = '"₹"#,##0.00';
  sheet.getColumn(8).numFmt = "0.00";
  rows.forEach((row) => {
    sheet.addRow({
      employeeName: row.employeeName,
      employeeCode: row.employeeCode,
      date: row.date,
      punchInTime: formatTime(row.punchInTime),
      punchOutTime: formatTime(row.punchOutTime),
      status: row.status,
      fineAmount: row.fineAmount,
      overtimeHours:
        Math.round((row.overtimeMinutes / 60) * 100) / 100,
      leave: row.leave,
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `Hansaria-Book-Attendance-${year}-${String(month).padStart(2, "0")}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
