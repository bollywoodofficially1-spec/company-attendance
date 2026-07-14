/**
 * ATTENDANCE APP — BACKEND
 * Paste this whole file into Extensions > Apps Script of your Google Sheet.
 * See SETUP-GUIDE.md for step-by-step instructions.
 */

const PHOTO_FOLDER_NAME   = 'AttendanceSelfies';
const DEFAULT_SHIFT_START = '09:30';   // 24hr HH:MM, used only for brand-new employees
const DEFAULT_SHIFT_END   = '18:30';
const DEFAULT_WEEKLY_OFF  = 'Sunday';  // comma-separated day names, e.g. "Sunday,Saturday"
const LATE_GRACE_MINUTES  = 10;        // minutes of grace before marking "Late"

// ---------- ENTRY POINTS ----------

function doPost(e) {
  let result;
  try {
    const body = JSON.parse(e.postData.contents);
    switch (body.action) {
      case 'checkEmployee':    result = checkEmployee(body.id); break;
      case 'registerEmployee': result = registerEmployee(body); break;
      case 'markAttendance':   result = markAttendance(body); break;
      case 'adminLogin':       result = { success: checkAuth(body.passcode) }; break;
      case 'getEmployees':     result = getEmployees(body.passcode); break;
      case 'updateEmployee':   result = updateEmployee(body); break;
      case 'deleteEmployee':   result = deleteEmployee(body); break;
      case 'getAttendance':    result = getAttendance(body); break;
      default:                 result = { success: false, message: 'Unknown action: ' + body.action };
    }
  } catch (err) {
    result = { success: false, message: 'Server error: ' + err.message };
  }
  return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({ success: true, message: 'Attendance API is running' }))
      .setMimeType(ContentService.MimeType.JSON);
}

// ---------- AUTH ----------

function checkAuth(passcode) {
  const stored = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE') || '1234';
  return String(passcode) === String(stored);
}

// ---------- SHEET HELPERS ----------

function getSS() { return SpreadsheetApp.getActiveSpreadsheet(); }

function getEmployeesSheet() {
  const ss = getSS();
  let sh = ss.getSheetByName('Employees');
  if (!sh) {
    sh = ss.insertSheet('Employees');
    sh.appendRow(['ID', 'Name', 'Department', 'Designation', 'ShiftStart', 'ShiftEnd', 'WeeklyOff', 'PhotoURL', 'Active', 'DateAdded']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function findEmployeeRow(sh, id) {
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === String(id).trim()) return i + 1; // 1-indexed sheet row
  }
  return -1;
}

function getOrCreateFolder(name) {
  const folders = DriveApp.getFoldersByName(name);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(name);
}

function savePhoto(base64, filename) {
  const folder = getOrCreateFolder(PHOTO_FOLDER_NAME);
  const clean = base64.split(',').pop();
  const bytes = Utilities.base64Decode(clean);
  const blob = Utilities.newBlob(bytes, 'image/jpeg', filename);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/uc?export=view&id=' + file.getId();
}

function getMonthSheetName(date) {
  return 'Att_' + Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM');
}

function getOrCreateMonthSheet(date) {
  const ss = getSS();
  const name = getMonthSheetName(date);
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(['Date', 'ID', 'Name', 'CheckIn', 'CheckOut', 'Status', 'LateBy(min)', 'SelfieCheckIn', 'SelfieCheckOut']);
    sh.setFrozenRows(1);
  }
  return sh;
}

// ---------- EMPLOYEE ACTIONS ----------

function checkEmployee(id) {
  const sh = getEmployeesSheet();
  const row = findEmployeeRow(sh, id);
  if (row === -1) return { success: true, exists: false };
  const v = sh.getRange(row, 1, 1, 10).getValues()[0];
  return {
    success: true, exists: true,
    employee: {
      id: v[0], name: v[1], department: v[2], designation: v[3],
      shiftStart: v[4], shiftEnd: v[5], weeklyOff: v[6], photoUrl: v[7], active: v[8]
    }
  };
}

function registerEmployee(body) {
  const sh = getEmployeesSheet();
  const row = findEmployeeRow(sh, body.id);
  const photoUrl = savePhoto(body.photo, body.id + '_profile_' + Date.now() + '.jpg');
  const now = new Date();
  if (row === -1) {
    sh.appendRow([
      body.id, body.name || ('Employee ' + body.id), 'Unassigned', 'Unassigned',
      DEFAULT_SHIFT_START, DEFAULT_SHIFT_END, DEFAULT_WEEKLY_OFF, photoUrl, true, now
    ]);
  } else {
    sh.getRange(row, 8).setValue(photoUrl);
    sh.getRange(row, 9).setValue(true);
    if (body.name) sh.getRange(row, 2).setValue(body.name);
  }
  return { success: true, photoUrl: photoUrl };
}

function markAttendance(body) {
  const empSh = getEmployeesSheet();
  const empRow = findEmployeeRow(empSh, body.id);
  if (empRow === -1) return { success: false, message: 'Employee ID not found. Please register first.' };

  const emp = empSh.getRange(empRow, 1, 1, 10).getValues()[0];
  const name = emp[1], shiftStart = emp[4], weeklyOff = String(emp[6] || '');
  const active = emp[8];
  if (active === false) return { success: false, message: 'This employee ID is inactive. Contact admin.' };

  const now = new Date();
  const tz = Session.getScriptTimeZone();
  const todayStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  const dayName = Utilities.formatDate(now, tz, 'EEEE');

  const monthSh = getOrCreateMonthSheet(now);
  const data = monthSh.getDataRange().getValues();
  let foundRow = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][1]).trim() === String(body.id).trim() && data[i][0] === todayStr) { foundRow = i + 1; break; }
  }

  const photoUrl = savePhoto(body.photo, body.id + '_' + Date.now() + '.jpg');

  if (foundRow === -1) {
    let status = 'Present';
    let lateBy = 0;
    const isWeeklyOff = weeklyOff.split(',').map(function (s) { return s.trim(); }).indexOf(dayName) !== -1;
    if (isWeeklyOff) {
      status = 'Weekly Off (Worked)';
    } else if (shiftStart) {
      const parts = String(shiftStart).split(':').map(Number);
      const shiftDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), parts[0], parts[1] || 0);
      const diffMin = Math.round((now - shiftDate) / 60000);
      if (diffMin > LATE_GRACE_MINUTES) { lateBy = diffMin; status = 'Late'; }
    }
    monthSh.appendRow([todayStr, body.id, name, now, '', status, lateBy, photoUrl, '']);
    return { success: true, type: 'checkin', time: Utilities.formatDate(now, tz, 'hh:mm a'), status: status };
  } else {
    const existingCheckout = monthSh.getRange(foundRow, 5).getValue();
    if (existingCheckout) return { success: false, message: 'You are already checked out for today.' };
    monthSh.getRange(foundRow, 5).setValue(now);
    monthSh.getRange(foundRow, 9).setValue(photoUrl);
    return { success: true, type: 'checkout', time: Utilities.formatDate(now, tz, 'hh:mm a') };
  }
}

// ---------- ADMIN ACTIONS ----------

function getEmployees(passcode) {
  if (!checkAuth(passcode)) return { success: false, message: 'Unauthorized' };
  const sh = getEmployeesSheet();
  const data = sh.getDataRange().getValues();
  const list = [];
  for (let i = 1; i < data.length; i++) {
    list.push({
      id: data[i][0], name: data[i][1], department: data[i][2], designation: data[i][3],
      shiftStart: data[i][4], shiftEnd: data[i][5], weeklyOff: data[i][6],
      photoUrl: data[i][7], active: data[i][8]
    });
  }
  return { success: true, employees: list };
}

function updateEmployee(body) {
  if (!checkAuth(body.passcode)) return { success: false, message: 'Unauthorized' };
  const sh = getEmployeesSheet();
  const row = findEmployeeRow(sh, body.id);
  if (row === -1) return { success: false, message: 'Not found' };
  if (body.name !== undefined)        sh.getRange(row, 2).setValue(body.name);
  if (body.department !== undefined)  sh.getRange(row, 3).setValue(body.department);
  if (body.designation !== undefined) sh.getRange(row, 4).setValue(body.designation);
  if (body.shiftStart !== undefined)  sh.getRange(row, 5).setValue(body.shiftStart);
  if (body.shiftEnd !== undefined)    sh.getRange(row, 6).setValue(body.shiftEnd);
  if (body.weeklyOff !== undefined)   sh.getRange(row, 7).setValue(body.weeklyOff);
  if (body.active !== undefined)      sh.getRange(row, 9).setValue(body.active);
  return { success: true };
}

function deleteEmployee(body) {
  if (!checkAuth(body.passcode)) return { success: false, message: 'Unauthorized' };
  const sh = getEmployeesSheet();
  const row = findEmployeeRow(sh, body.id);
  if (row === -1) return { success: false, message: 'Not found' };
  sh.deleteRow(row);
  return { success: true };
}

function getAttendance(body) {
  if (!checkAuth(body.passcode)) return { success: false, message: 'Unauthorized' };
  const ss = getSS();
  const sh = ss.getSheetByName('Att_' + body.month); // body.month = 'yyyy-MM'
  if (!sh) return { success: true, records: [] };
  const data = sh.getDataRange().getValues();
  const tz = Session.getScriptTimeZone();
  const records = [];
  for (let i = 1; i < data.length; i++) {
    if (body.id && String(data[i][1]).trim() !== String(body.id).trim()) continue;
    records.push({
      date: data[i][0], id: data[i][1], name: data[i][2],
      checkIn: data[i][3] ? Utilities.formatDate(new Date(data[i][3]), tz, 'hh:mm a') : '',
      checkOut: data[i][4] ? Utilities.formatDate(new Date(data[i][4]), tz, 'hh:mm a') : '',
      status: data[i][5], lateBy: data[i][6],
      selfieCheckIn: data[i][7], selfieCheckOut: data[i][8]
    });
  }
  return { success: true, records: records };
}

/**
 * Run this once manually from the Apps Script editor (select function
 * "setAdminPasscode" in the toolbar dropdown, click Run) to set your
 * own admin passcode instead of the default 1234.
 */
function setAdminPasscode() {
  PropertiesService.getScriptProperties().setProperty('ADMIN_PASSCODE', 'CHANGE-ME-1234');
}
