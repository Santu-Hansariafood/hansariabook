# Hansaria Book Application User Guide

## 1. What the application is for

Hansaria Book is a company workspace for employee self-service and day-to-day
HR administration. Employees can record attendance, apply for leave, submit
overtime, view payslips, check assigned assets, and contact support. Admin and
HR users manage employee information and review attendance and employee
requests. Company administrators have additional access to payroll, HR account,
and company setup tools.

The application is available in a web browser on desktop and mobile. Use a
current browser and sign in with the email address registered to your account.
Some features, such as taking an attendance selfie, require a camera-enabled
device and browser permission.

## 2. Roles and access

### Employee

Employees can access their dashboard, attendance, leave applications, overtime
timesheets, payslips, assigned assets, and IT support.

### HR

HR users can access the employee and HR operations available in their company
workspace, including employee records, attendance review and the attendance
station, leave approvals, overtime approvals, holidays, office policies,
meetings, assets, and support.

HR access is limited to the company workspace. HR users do not have the
administrator-only HR account registration, payroll register, or company
management and branding tools.

### Company administrator

Administrators have the HR operations above, as well as company setup and
administration. This includes registering HR accounts, importing employees in
bulk, managing company settings, and uploading and approving payroll registers.

### Super administrator

The super administrator has a separate company-management area. This guide
focuses on employee, HR, and company-administrator workflows.

## 3. Sign in and navigate

1. Open the application and choose **Log in**.
2. Enter the email address registered to your account.
3. Enter the one-time code sent to that email.
4. After sign-in, use the navigation menu to open the tools available to your
   role. On a smaller screen, use the mobile navigation menu.
5. Use **Dashboard** or **Home** to return to your role's overview.

Employee accounts are created when an administrator or HR user adds an
employee. The employee signs in using the email address on that employee
record. HR accounts are registered separately by a company administrator.

## 4. Employee guide

### Dashboard

The employee dashboard provides a quick view of personal work information, such
as recent attendance, leave balances and requests, holidays, salary details,
and available payslips. Use its shortcuts to reach common actions.

### Record attendance

1. Open **Attendance**.
   The **Scan** shortcut and punch actions are unavailable on Sundays and
   company holidays.
2. Read and confirm the selfie-attendance notice before opening the camera.
   If the company has configured an office location, allow device location
   access. Your location is checked automatically, and the selfie camera stays
   disabled until your device is detected within 50 meters of that office.
   If you are outside the boundary, the page displays **Please reach your
   office to punch in.**
3. If location tracking is enabled for your attendance mode, review and confirm
   its separate consent when asked. Location permission must also be allowed
   by the device.
4. Choose **Punch in** at the start of the work period or **Punch out** when
   finishing. The application opens the device's front-facing camera and
   automatically captures and uploads a selfie.
5. Wait for the success message and check the recorded punch time.

The selfie is attendance evidence and is shown to authorized admin/HR users
for review. A recorded selfie punch should not be interpreted as a completed
admin review. Use the authenticated manual attendance option if camera
attendance is unavailable or not suitable; follow your company's attendance
process and contact HR if you are unsure which method to use.

To avoid failed captures, allow camera access, use adequate lighting, keep the
camera unobstructed, and wait for the capture to finish before leaving the
screen. On mobile, use a browser that supports camera access and keep the page
open during capture.

### Apply for leave

1. Open **Apply Leave**.
2. Select the leave type and start and end dates.
3. Add a reason for the approver; a supporting document link may also be
   provided.
4. Submit the request and check its status later. A pending request can be
   edited while it remains pending. Contact HR if a submitted request needs
   attention.

### Submit overtime

1. Open **Overtime**.
2. Enter the start time, end time, and a description for each extra-work
   period. Add another entry if needed.
3. Save the timesheet. The submission is for the current work date; it cannot
   be backdated in this form.
4. Check the submission status. Admin/HR approval is required.

### Payslips, assets, and support

- Open **Payslips** to view or download payslips released to your account. If a
  payslip is missing, contact HR or the company administrator.
- Open **Assets** to view company assets assigned to you.
- Open **IT support** to raise or follow up on a support request.

## 5. HR and administrator guide

### Onboard and maintain employees

1. Open **Employees**.
2. Choose **Add employee** and complete the employee, guardian, emergency
   contact, organization, bank, and monthly salary information. Guardian name
   and emergency contact number are required.
3. Choose the employee's highest education level. The form enables the
   applicable Secondary, Higher Secondary (10+2), Graduation, and Masters
   sections; choosing **No education** disables them all. Education details
   may be left blank; complete all fields for any education record you enter.
   PF UAN is optional, but if provided it must contain exactly 12 digits.
4. Enter monthly gross salary components and employee deductions. Employer PF
   is recorded separately and is not deducted from the employee's in-hand
   salary.
5. For a face reference photo, follow the consent notice in the employee form.
   The employee photo is used on the employee profile and ID card, and the
   optional face profile supports face verification. Keep the employee's
   permission and photo current.
6. Save the employee record. Choose **Save and add another** to keep the form
   open for another employee in the same business. The employee login is created
   automatically using the employee email; the employee signs in with a
   one-time email code.
7. Use the employee list to search, filter, and edit employee records. Edit
   loads the saved education and monthly salary structure. Sensitive identity
   and bank numbers are never displayed; the form shows whether a value is on
   file, and leaving it blank keeps the saved value. Enter a replacement only
   when it needs to change. Employee letters and email signatures use the
   selected employee's business name and logo. You can also access employee
   documents or ID-card actions available to your role.
   Administrators can choose a card color and landscape or vertical (portrait)
   orientation before printing. The card includes the employee's email and
   mobile number when those details are available.

Company administrators can also download the employee Excel template and
import employees in bulk. Keep required column names unchanged, fill each
required field, and upload the workbook from **Employees**. Education and PF
UAN columns may be omitted or left blank. Review the import results for
row-level errors before assuming every row was created. Guardian name and
emergency contact number are required. Newly imported employees appear first in
the list.

### Review attendance and selfies

1. Open **Attendance** and choose the attendance date. Use the employee filter
   to narrow the results.
2. Review punch-in and punch-out times, attendance status, and recording
   method. Select a punch time to view its photo when one is available.
3. Review selfie evidence and its review status. Attendance records can be
   edited by authorized users.
4. Download the Excel register by selecting an export month and choosing
   **Download Excel**.

### Review employee location history

1. Open **Employee locations** under Attendance.
2. Select an employee and attendance date, then choose **View route**.
3. Review the consented punch and movement points in time order, their
   coordinates, and the estimated straight-line distance between recorded
   points. Use **View map** for a point's map location.

Location tracking is available only for employees whose attendance settings
enable location and who consent to tracking during their shift. Tracking
requires the employee to keep the app open and stops at punch-out or when
consent is withdrawn. No office location needs to be configured. The route
distance is an estimate between GPS samples, not road distance.

### Use the shared face attendance kiosk

1. Open `/lens` on the shared attendance device and sign in with an admin or HR
   account. The kiosk opens without the rest of the admin navigation.
2. The employee at the camera must accept the face-identification and
   attendance-photo notice, then choose **Start face scan**.
3. Follow the countdown prompts to look at the camera, move your head, and
   return to center. The kiosk captures the frames automatically, identifies
   the employee from active enrolled face profiles, and records punch-in or
   punch-out.
4. Employees configured for location attendance must also consent to location
   tracking. The office geofence and Sunday/holiday restrictions still apply.

The kiosk requires a fresh GPS fix when `/lens` opens and before each punch.
When an office boundary is configured, the fix is checked against its geofence.
Continuous employee movement tracking remains subject to employee location
consent and is not provided by the shared kiosk device.

Only the final punch photo is retained as attendance evidence, for up to 90
days. Unknown or ambiguous faces are not punched; ask an admin to enroll or
update the employee's face profile.

### Use the attendance station

The **Face attendance** / **Attendance station** page is intended for a shared
device:

- For today's attendance, find and select the employee, then use the attendance
  controls on the station.
- For a past date, select the employee and date, enter the punch-in time and,
  if known, the optional punch-out time, then choose **Save for admin
  approval**.
- Past station entries are pending approval. They cannot overwrite attendance
  from another recording source. Past-date entries are also unavailable for a
  payroll-locked month.

### Approve station entries

1. Open **Attendance** and select the date and, optionally, an employee.
2. Review entries marked **Pending station approval**.
3. Choose **Approve** on an individual entry, or **Approve all pending** to
   approve pending station entries matching the selected date and employee
   filter.
4. Confirm the result in the attendance record. Approval is for station/manual
   entries; it is not a general approval of every attendance record.

### Review leave and overtime requests

- In **Leave Approvals**, filter by request status, search for an employee or
  request, and review the dates and reason. Approve or reject the request.
  Add remarks when rejecting if useful.
- Open **Leave Balances** to assign annual days for an employee, leave type,
  and year. Leave-type defaults are suggestions only; every employee needs an
  explicit assignment before requesting that leave. The balance list shows
  assigned, carried-forward, used, and remaining days.
- In **Carry-forward options**, enable carry-forward by leave type and set its
  maximum. When an assignment is saved for a new year, unused prior-year days
  are copied up to that cap. Carry-forward is disabled by default.
- In **Overtime Approvals**, review employee timesheet submissions and take the
  appropriate action under company policy.

### Payroll and company administration

Payroll register upload and HR account registration are administrator-only.

- **Payroll register:** Download the workbook template, select the payroll
  month and year, upload the completed workbook, and review validation results.
  Uploading stores and validates the data; it does not by itself release
  payslips. Review and approve the payroll batch before payslips become
  available to employees. Check attendance and employee details before
  generating payroll. Once a payroll run is created, attendance for that month
  is locked from punch, station, review, and edit changes. Payslips show gross
  salary, employee PF and other deductions, employer PF separately, and the
  final in-hand salary. Employer PF is not subtracted from the employee's
  in-hand amount.
- **HR accounts:** Register HR staff using their name and work email, then
  select the employees that account can manage. Use **Manage employees** to
  change an existing HR account's assignment. HR access is limited to those
  employees' profiles and related records, including attendance, leave,
  overtime, assets, support requests, documents, and payslips. Existing HR
  accounts have no employee access until assigned. Employees created by an HR
  user are automatically assigned to that HR account. These assignments are
  company-specific for HR accounts that belong to multiple companies.
- **Company settings:** Use the available company management, branding,
  holidays, office location, office policy, and meeting tools to maintain
  company information and communicate applicable rules. Set the office
  coordinates under **Office location**; employee punch-in is then restricted
  to a 50-meter radius. Punch-out is not restricted by the office geofence.

## 6. Good practices and troubleshooting

- Keep employee names, work email addresses, employee codes, branch,
  department, designation, shift, and salary information accurate.
- Review attendance, selfies, and employee requests promptly. Do not approve a
  record without checking the relevant details and following company policy.
- Request employee consent before capturing or updating a face reference photo.
  Treat selfies, identity information, bank information, and payroll data as
  confidential; access them only for authorized work.
- If an employee cannot sign in, confirm the registered email address and ask
  them to check their email for the one-time code.
- If a camera does not open, allow camera permission in the browser and device
  settings, close other applications using the camera, and retry. A secure
  browser connection may be required for camera access.
- If a face reference photo or selfie is unavailable, the wrong employee is
  shown, a request is stuck, or a status looks incorrect, record the employee
  and date and contact the company administrator or HR. Do not create a
  duplicate record to work around an unclear status.
- If a page reports a validation error, check required fields, date ranges,
  employee selection, and workbook headings. For imports, use the supplied
  template and fix the specific rows reported as invalid.

## 7. Quick reference

| Task | Where to go | Who can do it |
| --- | --- | --- |
| Punch in/out and review personal attendance | Dashboard or Attendance | Employee |
| Apply for leave / submit overtime | Apply Leave / Overtime | Employee |
| View payslips and assigned assets | Payslips / Assets | Employee |
| Add or update employee records | Employees | HR, administrator |
| Import employees by Excel | Employees | Administrator |
| Review attendance, selfies, and station approvals | Attendance | HR, administrator |
| Record shared-device attendance | Face attendance / Attendance station | HR, administrator |
| Approve leave and overtime | Leave Approvals / Overtime Approvals | HR, administrator |
| Set office geofence location | Office location | Administrator |
| Register HR accounts and manage payroll | HR accounts / Payroll register | Administrator |
