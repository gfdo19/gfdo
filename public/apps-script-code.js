// ============================================
// সমিতি ম্যানেজার - Google Apps Script Backend
// এই কোড Google Apps Script এ পেস্ট করুন
// ============================================

// স্প্রেডশিট রেফারেন্স
function getSpreadsheet() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateSheet(name, headers) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers && headers.length > 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    }
  }
  return sheet;
}

// monthly_dues ফিল্ড অর্ডার (৮টি রো প্রতি সদস্য)
var MONTHLY_FIELDS = ["memberId", "id", "month", "amount", "status", "paidDate", "receiver", "receiptUrl"];
var ROWS_PER_MEMBER = MONTHLY_FIELDS.length;

// শিট ইনিশিয়ালাইজ - আপডেটেড হেডার সহ
function initSheets() {
  getOrCreateSheet("members", [
    "id", "memberId", "name", "phone", "email", "photo", "nidCard",
    "dateOfBirth", "group", "assignedAdmin", "designation",
    "nomineeName", "nomineePhone", "nomineeNid", "nomineeNidUrl", "nomineeRelationship",
    "username", "password", "role", "avatar", "joinDate", "active", "agreementPaper",
    "memberGroup", "shares", "addFee", "addFeeReceipt", "memberStatus"
  ]);
  
  // groups শিট
  getOrCreateSheet("groups", ["id", "name", "startDate", "description", "annualDueAmount", "monthlyRates", "createdAt"]);
  
  // monthly_dues - কলাম ভিত্তিক স্ট্রাকচার (হেডার ছাড়া)
  var ss = getSpreadsheet();
  var monthlySheet = ss.getSheetByName("monthly_dues");
  if (!monthlySheet) {
    monthlySheet = ss.insertSheet("monthly_dues");
  }
  
  getOrCreateSheet("annual_dues", ["id", "memberId", "year", "totalAmount", "amount", "status", "paidDate", "receiver", "receiptUrl", "payments"]);
  getOrCreateSheet("special_dues", ["id", "memberId", "title", "totalAmount", "amount", "status", "paidDate", "receiver", "receiptUrl", "payments"]);
  getOrCreateSheet("special_due_definitions", ["id", "title", "amount", "description", "createdAt"]);
  getOrCreateSheet("expenses", ["id", "description", "amount", "date", "category", "approvedBy"]);
  getOrCreateSheet("investments", ["id", "description", "amount", "date", "type", "status", "recipientName", "recipientPhone", "recipientAddress", "recipientNidUrl", "agreementUrl", "totalInstallments", "installmentAmount", "returnAmount", "returnDate", "profitAmount", "lossAmount", "totalPaid", "payments", "approvedBy", "adminId"]);
  getOrCreateSheet("settings", ["key", "value"]);
  getOrCreateSheet("notifications", ["id", "title", "message", "target", "createdBy", "createdByName", "createdAt", "readBy", "dismissedBy"]);
  getOrCreateSheet("push_subscriptions", ["id", "samiti_code", "member_id", "endpoint", "p256dh", "auth", "created_at"]);
  getOrCreateSheet("payment_records", ["id", "memberId", "memberName", "monthFrom", "monthTo", "monthCount", "monthlyAmount", "perMonthAmount", "annualAmount", "specialAmounts", "grandTotal", "receiptNumber", "receiptUrl", "receiver", "paidDate", "createdAt"]);
   getOrCreateSheet("bank_transactions", ["id", "type", "amount", "date", "description", "receiptUrl", "bankName", "accountInfo", "recordedBy", "adminId", "status", "createdAt"]);
  getOrCreateSheet("payment_requests", ["id", "memberId", "memberName", "assignedAdmin", "monthFrom", "monthTo", "monthCount", "monthlyAmount", "perMonthAmount", "annualAmount", "grandTotal", "paymentMethod", "paymentProofUrl", "status", "adminNote", "createdAt", "reviewedAt", "reviewedBy"]);
  getOrCreateSheet("withdrawals", ["id", "memberId", "amount", "totalDeposited", "adminId", "adminName", "applicationUrl", "note", "date", "createdAt"]);
  
  // ডিফল্ট অ্যাডমিন তৈরি
  var membersSheet = getSpreadsheet().getSheetByName("members");
  if (membersSheet.getLastRow() <= 1) {
    var headers = membersSheet.getRange(1, 1, 1, membersSheet.getLastColumn()).getValues()[0];
    var defaultAdmin = {
      id: generateId(),
      memberId: "0001",
      name: "অ্যাডমিনিস্ট্রেটর",
      phone: "০১৭০০-০০০০০০",
      email: "",
      photo: "",
      nidCard: "",
      dateOfBirth: "",
      group: "",
      assignedAdmin: "",
      nomineeName: "",
      nomineePhone: "",
      nomineeNid: "",
      nomineeRelationship: "",
      username: "admin",
      password: "admin123",
      role: "administrator",
      avatar: "অ",
      joinDate: new Date().toISOString().split("T")[0],
      active: true,
      agreementPaper: ""
    };
    var row = headers.map(function(h) { return defaultAdmin[h] !== undefined ? defaultAdmin[h] : ""; });
    membersSheet.appendRow(row);
  }
  
  // ডিফল্ট সেটিংস
  var settingsSheet = getSpreadsheet().getSheetByName("settings");
  if (settingsSheet.getLastRow() <= 1) {
    settingsSheet.appendRow(["monthlyAmount", "500"]);
    settingsSheet.appendRow(["orgName", "GFDO"]);
    settingsSheet.appendRow(["orgDescription", "Gudighata Friends Development Organization"]);
  }
  
  // পুরনো ডেটা মাইগ্রেশন চেক
  migrateMonthlyDuesToColumnBased();
  
  // annual_dues ও special_dues এ payments ও totalAmount কলাম মাইগ্রেশন
  migrateAddMissingColumns("annual_dues", ["totalAmount", "payments"]);
  migrateAddMissingColumns("special_dues", ["totalAmount", "payments"]);
  migrateAddMissingColumns("bank_transactions", ["adminId"]);
  migrateAddMissingColumns("groups", ["monthlyRates"]);
  migrateAddMissingColumns("members", ["designation", "nomineeNidUrl", "memberGroup", "shares", "addFee", "addFeeReceipt", "memberStatus"]);
  migrateAddMissingColumns("investments", ["recipientName", "recipientPhone", "recipientAddress", "recipientNidUrl", "agreementUrl", "totalInstallments", "installmentAmount", "profitAmount", "lossAmount", "totalPaid", "payments", "adminId"]);
  getOrCreateSheet("banners", ["id", "imageUrl", "title", "link", "order", "active", "createdAt"]);

  // JSON payments কে কলামে মাইগ্রেট
  migratePaymentsJsonToColumns("annual_dues");
  migratePaymentsJsonToColumns("special_dues");
  migrateInvestmentPaymentsJsonToColumns();
}

// বিদ্যমান শিটে অনুপস্থিত কলাম যোগ করা
function migrateAddMissingColumns(sheetName, requiredColumns) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 1) return;
  
  var lastCol = sheet.getLastColumn();
  var headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  
  for (var i = 0; i < requiredColumns.length; i++) {
    var col = requiredColumns[i];
    if (headers.indexOf(col) === -1) {
      var newCol = lastCol + 1;
      sheet.getRange(1, newCol).setValue(col);
      sheet.getRange(1, newCol).setFontWeight("bold");
      headers.push(col);
      lastCol = newCol;
    }
  }
}

// ===== কলাম-ভিত্তিক পেমেন্ট সিস্টেম (annual_dues, special_dues) =====
var PAYMENT_COL_FIELDS = ["amount", "paidDate", "receiver", "receiptNumber", "receiptUrl"];

// ===== ইনভেস্টমেন্ট পেমেন্ট কলাম ফিল্ড =====
var INV_PAYMENT_COL_FIELDS = ["amount", "paidDate", "receiptUrl", "note", "type"];

function getMaxPaymentIndex(headers) {
  var maxIdx = 0;
  for (var i = 0; i < headers.length; i++) {
    var match = String(headers[i]).match(/^p(\d+)_/);
    if (match) {
      var idx = parseInt(match[1], 10);
      if (idx > maxIdx) maxIdx = idx;
    }
  }
  return maxIdx;
}

function readPaymentsFromColumns(rowData, headers) {
  var maxIdx = getMaxPaymentIndex(headers);
  var payments = [];
  for (var n = 1; n <= maxIdx; n++) {
    var amtCol = headers.indexOf("p" + n + "_amount");
    if (amtCol === -1) continue;
    var amt = Number(rowData[amtCol]) || 0;
    if (amt === 0) continue;
    var payment = { id: "p" + n, amount: amt };
    for (var f = 0; f < PAYMENT_COL_FIELDS.length; f++) {
      var field = PAYMENT_COL_FIELDS[f];
      if (field === "amount") continue;
      var col = headers.indexOf("p" + n + "_" + field);
      payment[field] = col !== -1 ? (rowData[col] !== undefined ? rowData[col] : "") : "";
    }
    payments.push(payment);
  }
  return payments;
}

function writePaymentToColumns(sheet, rowIndex, headers, payment, paymentIndex) {
  for (var f = 0; f < PAYMENT_COL_FIELDS.length; f++) {
    var colName = "p" + paymentIndex + "_" + PAYMENT_COL_FIELDS[f];
    if (headers.indexOf(colName) === -1) {
      var newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue(colName);
      sheet.getRange(1, newCol).setFontWeight("bold");
      headers.push(colName);
    }
  }
  var values = {
    amount: Number(payment.amount) || 0,
    paidDate: payment.paidDate || "",
    receiver: payment.receiver || "",
    receiptNumber: payment.receiptNumber || "",
    receiptUrl: payment.receiptUrl || ""
  };
  for (var field in values) {
    var col = headers.indexOf("p" + paymentIndex + "_" + field);
    if (col !== -1) {
      sheet.getRange(rowIndex, col + 1).setValue(values[field]);
    }
  }
}

// ===== ইনভেস্টমেন্ট পেমেন্ট কলাম-ভিত্তিক সিস্টেম =====
function getMaxInvPaymentIndex(headers) {
  var maxIdx = 0;
  for (var i = 0; i < headers.length; i++) {
    var match = String(headers[i]).match(/^ip(\d+)_/);
    if (match) {
      var idx = parseInt(match[1], 10);
      if (idx > maxIdx) maxIdx = idx;
    }
  }
  return maxIdx;
}

function readInvPaymentsFromColumns(rowData, headers) {
  var maxIdx = getMaxInvPaymentIndex(headers);
  var payments = [];
  for (var n = 1; n <= maxIdx; n++) {
    var amtCol = headers.indexOf("ip" + n + "_amount");
    if (amtCol === -1) continue;
    var amt = Number(rowData[amtCol]) || 0;
    if (amt === 0) continue;
    var payment = { id: "ip" + n, amount: amt };
    for (var f = 0; f < INV_PAYMENT_COL_FIELDS.length; f++) {
      var field = INV_PAYMENT_COL_FIELDS[f];
      if (field === "amount") continue;
      var col = headers.indexOf("ip" + n + "_" + field);
      payment[field] = col !== -1 ? (rowData[col] !== undefined ? rowData[col] : "") : "";
    }
    payments.push(payment);
  }
  return payments;
}

function writeInvPaymentToColumns(sheet, rowIndex, headers, payment, paymentIndex) {
  for (var f = 0; f < INV_PAYMENT_COL_FIELDS.length; f++) {
    var colName = "ip" + paymentIndex + "_" + INV_PAYMENT_COL_FIELDS[f];
    if (headers.indexOf(colName) === -1) {
      var newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue(colName);
      sheet.getRange(1, newCol).setFontWeight("bold");
      headers.push(colName);
    }
  }
  var values = {
    amount: Number(payment.amount) || 0,
    paidDate: payment.paidDate || "",
    receiptUrl: payment.receiptUrl || "",
    note: payment.note || "",
    type: payment.type || "installment"
  };
  for (var field in values) {
    var col = headers.indexOf("ip" + paymentIndex + "_" + field);
    if (col !== -1) {
      sheet.getRange(rowIndex, col + 1).setValue(values[field]);
    }
  }
}

function migrateInvestmentPaymentsJsonToColumns() {
  var sheet = getSpreadsheet().getSheetByName("investments");
  if (!sheet || sheet.getLastRow() <= 1) return;
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var paymentsCol = headers.indexOf("payments");
  if (paymentsCol === -1) return;
  
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  
  for (var i = 0; i < data.length; i++) {
    var existingColPayments = readInvPaymentsFromColumns(data[i], headers);
    if (existingColPayments.length > 0) continue;
    
    var paymentsJson = data[i][paymentsCol];
    var payments = [];
    
    if (paymentsJson && String(paymentsJson).trim() !== "" && String(paymentsJson).trim() !== "[]") {
      try {
        payments = JSON.parse(String(paymentsJson));
        if (!Array.isArray(payments)) payments = [];
      } catch(e) { payments = []; }
    }
    
    if (payments.length === 0) continue;
    
    for (var p = 0; p < payments.length; p++) {
      writeInvPaymentToColumns(sheet, i + 2, headers, payments[p], p + 1);
      headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    }
    
    sheet.getRange(i + 2, paymentsCol + 1).setValue("");
  }
}

// ইনভেস্টমেন্ট তালিকা পেমেন্ট কলামসহ পড়া
function getInvestmentsWithPayments() {
  var sheet = getSpreadsheet().getSheetByName("investments");
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  
  var results = [];
  for (var i = 0; i < data.length; i++) {
    var row = {};
    for (var h = 0; h < headers.length; h++) {
      if (String(headers[h]).match(/^ip\d+_/)) continue;
      if (headers[h] === "payments") continue;
      row[headers[h]] = data[i][h];
    }
    
    var payments = readInvPaymentsFromColumns(data[i], headers);
    
    // Fallback: JSON payments কলাম থেকে পড়া
    if (payments.length === 0) {
      var paymentsCol = headers.indexOf("payments");
      if (paymentsCol !== -1 && data[i][paymentsCol]) {
        try {
          var parsed = JSON.parse(String(data[i][paymentsCol]));
          if (Array.isArray(parsed)) payments = parsed;
        } catch(e) {}
      }
    }
    
    row.payments = payments;
    results.push(row);
  }
  return results;
}

function migratePaymentsJsonToColumns(sheetName) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return;
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var paymentsCol = headers.indexOf("payments");
  if (paymentsCol === -1) return;
  var amountCol = headers.indexOf("amount");
  
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  
  for (var i = 0; i < data.length; i++) {
    var existingColPayments = readPaymentsFromColumns(data[i], headers);
    if (existingColPayments.length > 0) continue;
    
    var paymentsJson = data[i][paymentsCol];
    var payments = [];
    
    if (paymentsJson && String(paymentsJson).trim() !== "" && String(paymentsJson).trim() !== "[]") {
      try {
        payments = JSON.parse(String(paymentsJson));
        if (!Array.isArray(payments)) payments = [];
      } catch(e) { payments = []; }
    }
    
    if (payments.length === 0 && amountCol !== -1 && Number(data[i][amountCol]) > 0) {
      payments = [{
        amount: Number(data[i][amountCol]),
        paidDate: data[i][headers.indexOf("paidDate")] || "",
        receiver: data[i][headers.indexOf("receiver")] || "",
        receiptNumber: "",
        receiptUrl: data[i][headers.indexOf("receiptUrl")] || ""
      }];
    }
    
    if (payments.length === 0) continue;
    
    for (var p = 0; p < payments.length; p++) {
      writePaymentToColumns(sheet, i + 2, headers, payments[p], p + 1);
      headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    }
    
    sheet.getRange(i + 2, paymentsCol + 1).setValue("");
  }
}

function readDuesWithPayments(sheetName, memberId) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  
  var results = [];
  for (var i = 0; i < data.length; i++) {
    var row = {};
    for (var h = 0; h < headers.length; h++) {
      if (String(headers[h]).match(/^p\d+_/)) continue;
      if (headers[h] === "payments") continue;
      row[headers[h]] = data[i][h];
    }
    
    var payments = readPaymentsFromColumns(data[i], headers);
    
    if (payments.length === 0) {
      var paymentsCol = headers.indexOf("payments");
      if (paymentsCol !== -1 && data[i][paymentsCol]) {
        try {
          var parsed = JSON.parse(String(data[i][paymentsCol]));
          if (Array.isArray(parsed)) payments = parsed;
        } catch(e) {}
      }
    }
    
    row.payments = payments;
    results.push(row);
  }
  
  if (memberId) {
    results = results.filter(function(r) { return String(r.memberId) === String(memberId); });
  }
  
  return results;
}

function handleLookupReceipt(receiptNumber) {
  if (!receiptNumber) return { found: false };
  var rn = String(receiptNumber).trim();
  
  var records = sheetToArray("payment_records");
  var found = records.find(function(r) { 
    return String(r.receiptNumber || "").trim() === rn && r.receiptUrl; 
  });
  if (found) return { found: true, receiptUrl: found.receiptUrl };
  
  var annualDues = readDuesWithPayments("annual_dues");
  for (var i = 0; i < annualDues.length; i++) {
    var aPayments = annualDues[i].payments || [];
    for (var p = 0; p < aPayments.length; p++) {
      if (String(aPayments[p].receiptNumber || "").trim() === rn && aPayments[p].receiptUrl) {
        return { found: true, receiptUrl: aPayments[p].receiptUrl };
      }
    }
  }
  
  var specialDues = readDuesWithPayments("special_dues");
  for (var j = 0; j < specialDues.length; j++) {
    var sPayments = specialDues[j].payments || [];
    for (var q = 0; q < sPayments.length; q++) {
      if (String(sPayments[q].receiptNumber || "").trim() === rn && sPayments[q].receiptUrl) {
        return { found: true, receiptUrl: sPayments[q].receiptUrl };
      }
    }
  }
  
  return { found: false };
}

function generateId() {
  return Utilities.getUuid().substring(0, 8);
}

// ===== বাংলা মাসের লেবেল থেকে নিউমেরিক ভ্যালু =====
var BANGLA_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

function monthLabelToNumeric(label) {
  if (!label) return 0;
  var parts = String(label).trim().split(/\s+/);
  if (parts.length < 2) return 0;
  var monthName = parts[0];
  var year = parseInt(parts[1], 10) || 0;
  var monthIdx = BANGLA_MONTHS.indexOf(monthName);
  if (monthIdx === -1) return 0;
  return year * 12 + monthIdx;
}

function getMonthlyRateForMonth(monthLabel, monthlyRates) {
  if (!monthlyRates || !Array.isArray(monthlyRates) || monthlyRates.length === 0) return 0;
  var monthNum = monthLabelToNumeric(monthLabel);
  if (monthNum === 0) return Number(monthlyRates[0].amount) || 0;
  
  for (var i = monthlyRates.length - 1; i >= 0; i--) {
    var fromNum = monthLabelToNumeric(monthlyRates[i].fromMonth);
    var toNum = monthlyRates[i].toMonth ? monthLabelToNumeric(monthlyRates[i].toMonth) : 999999;
    if (monthNum >= fromNum && monthNum <= toNum) {
      return Number(monthlyRates[i].amount) || 0;
    }
  }
  return Number(monthlyRates[0].amount) || 0;
}

// ===== মাইগ্রেশন: রো-ভিত্তিক → কলাম-ভিত্তিক =====
function migrateMonthlyDuesToColumnBased() {
  var sheet = getSpreadsheet().getSheetByName("monthly_dues");
  if (!sheet || sheet.getLastRow() < 1) return;
  
  // চেক করুন এটি পুরনো ফরম্যাটে আছে কিনা (Row 1, Col A = "id" হলে পুরনো)
  var firstCell = sheet.getRange(1, 1).getValue();
  if (String(firstCell) !== "id") return; // ইতিমধ্যে নতুন ফরম্যাটে আছে বা খালি
  
  // পুরনো ডেটা পড়ুন
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    // শুধু হেডার আছে, ক্লিয়ার করে দিন
    sheet.clear();
    return;
  }
  
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  
  // পুরনো ডেটা থেকে MonthlyDue অবজেক্ট তৈরি
  var oldDues = data.map(function(row) {
    var obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });
    return obj;
  });
  
  // সদস্য আইডি অনুযায়ী গ্রুপ করুন
  var memberGroups = {};
  oldDues.forEach(function(due) {
    var mid = String(due.memberId);
    if (!memberGroups[mid]) memberGroups[mid] = [];
    memberGroups[mid].push(due);
  });
  
  // শিট ক্লিয়ার করুন
  sheet.clear();
  
  // নতুন কলাম-ভিত্তিক ফরম্যাটে লিখুন
  var currentRow = 1;
  var memberIds = Object.keys(memberGroups);
  
  for (var m = 0; m < memberIds.length; m++) {
    var memberId = memberIds[m];
    var dues = memberGroups[memberId];
    
    // ৮টি রো লিখুন
    for (var f = 0; f < MONTHLY_FIELDS.length; f++) {
      var fieldName = MONTHLY_FIELDS[f];
      var rowData = [fieldName]; // Column A = ফিল্ড নাম
      
      for (var d = 0; d < dues.length; d++) {
        rowData.push(dues[d][fieldName] !== undefined ? dues[d][fieldName] : "");
      }
      
      sheet.getRange(currentRow + f, 1, 1, rowData.length).setValues([rowData]);
    }
    
    // প্রথম রো (memberId রো) বোল্ড করুন
    sheet.getRange(currentRow, 1, 1, dues.length + 1).setFontWeight("bold");
    
    currentRow += ROWS_PER_MEMBER;
  }
}

// ===== কলাম-ভিত্তিক monthly_dues থেকে ডেটা পড়া =====
function getMonthlyDuesColumnBased(memberId) {
  var sheet = getSpreadsheet().getSheetByName("monthly_dues");
  if (!sheet || sheet.getLastRow() < 1) return [];
  
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastCol < 2) return []; // কোনো ডেটা নেই
  
  var allData = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var results = [];
  
  // ৮-রো ব্লক হিসেবে পড়ুন
  for (var blockStart = 0; blockStart < lastRow; blockStart += ROWS_PER_MEMBER) {
    // প্রথম রো হবে memberId রো
    if (blockStart >= allData.length) break;
    if (String(allData[blockStart][0]) !== "memberId") continue;
    
    var blockMemberId = String(allData[blockStart][1]); // প্রথম এন্ট্রির memberId
    
    // ফিল্টার: নির্দিষ্ট সদস্যের ডেটা চাইলে
    if (memberId && blockMemberId !== String(memberId)) continue;
    
    // প্রতিটি কলাম (B থেকে শুরু) = একটি এন্ট্রি
    for (var col = 1; col < lastCol; col++) {
      // খালি কলাম স্কিপ করুন
      var entryMemberId = allData[blockStart][col];
      if (!entryMemberId || String(entryMemberId) === "") continue;
      
      var entry = {};
      for (var f = 0; f < MONTHLY_FIELDS.length; f++) {
        var rowIdx = blockStart + f;
        if (rowIdx < allData.length) {
          entry[MONTHLY_FIELDS[f]] = allData[rowIdx][col];
        } else {
          entry[MONTHLY_FIELDS[f]] = "";
        }
      }
      results.push(entry);
    }
  }
  
  return results;
}

// ===== কলাম-ভিত্তিক monthly_due যোগ =====
function addMonthlyDueColumnBased(dueData) {
  var sheet = getSpreadsheet().getSheetByName("monthly_dues");
  var id = generateId();
  var memberId = String(dueData.memberId);
  
  var lastRow = sheet.getLastRow();
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  
  // সদস্যের ব্লক খুঁজুন
  var blockStartRow = -1;
  if (lastRow >= 1) {
    var colA = sheet.getRange(1, 1, lastRow, 1).getValues();
    for (var r = 0; r < colA.length; r += ROWS_PER_MEMBER) {
      if (String(colA[r][0]) === "memberId") {
        // এই ব্লকের memberId চেক করুন
        if (lastCol >= 2) {
          var existingMemberId = sheet.getRange(r + 1, 2).getValue();
          if (String(existingMemberId) === memberId) {
            blockStartRow = r + 1; // 1-indexed
            break;
          }
        }
      }
    }
  }
  
  // সদস্যের ব্লক না থাকলে নতুন তৈরি করুন
  if (blockStartRow === -1) {
    blockStartRow = lastRow + 1;
    // Column A তে ফিল্ড নাম লিখুন
    var fieldLabels = MONTHLY_FIELDS.map(function(f) { return [f]; });
    sheet.getRange(blockStartRow, 1, ROWS_PER_MEMBER, 1).setValues(fieldLabels);
    // প্রথম রো বোল্ড
    sheet.getRange(blockStartRow, 1, 1, 1).setFontWeight("bold");
    lastCol = 1;
  }
  
  // পরবর্তী খালি কলাম খুঁজুন
  var nextCol = 2; // Column B থেকে শুরু
  if (lastCol >= 2) {
    // ব্লকের প্রথম রো (memberId) থেকে সবচেয়ে শেষ ভ্যালু সহ কলাম খুঁজুন
    var memberIdRow = sheet.getRange(blockStartRow, 1, 1, lastCol).getValues()[0];
    for (var c = memberIdRow.length - 1; c >= 1; c--) {
      if (memberIdRow[c] !== "" && memberIdRow[c] !== null && memberIdRow[c] !== undefined) {
        nextCol = c + 2; // পরবর্তী খালি কলাম
        break;
      }
    }
  }
  
  // ডেটা লিখুন
  var dueValues = {
    memberId: memberId,
    id: id,
    month: dueData.month || "",
    amount: dueData.amount || 0,
    status: dueData.status || "unpaid",
    paidDate: dueData.paidDate || "",
    receiver: dueData.receiver || "",
    receiptUrl: dueData.receiptUrl || ""
  };
  
  var colValues = MONTHLY_FIELDS.map(function(f) { return [dueValues[f]]; });
  sheet.getRange(blockStartRow, nextCol, ROWS_PER_MEMBER, 1).setValues(colValues);
  
  // প্রথম রো (memberId) বোল্ড
  sheet.getRange(blockStartRow, nextCol, 1, 1).setFontWeight("bold");
  
  dueData.id = id;
  return dueData;
}

// ===== কলাম-ভিত্তিক monthly_due আপডেট =====
function updateMonthlyDueColumnBased(dueId, updates) {
  var sheet = getSpreadsheet().getSheetByName("monthly_dues");
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 2) throw new Error("ডাটা পাওয়া যায়নি");
  
  var allData = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  
  // id ফিল্ডের রো অফসেট = 1 (MONTHLY_FIELDS এ index 1)
  var idFieldIndex = MONTHLY_FIELDS.indexOf("id");
  
  // সব ব্লক থেকে id খুঁজুন
  for (var blockStart = 0; blockStart < lastRow; blockStart += ROWS_PER_MEMBER) {
    if (String(allData[blockStart][0]) !== "memberId") continue;
    
    var idRowIdx = blockStart + idFieldIndex;
    if (idRowIdx >= allData.length) continue;
    
    for (var col = 1; col < lastCol; col++) {
      if (String(allData[idRowIdx][col]) === String(dueId)) {
        // পাওয়া গেছে! আপডেট করুন
        for (var f = 0; f < MONTHLY_FIELDS.length; f++) {
          var field = MONTHLY_FIELDS[f];
          if (updates[field] !== undefined && field !== "id" && field !== "memberId") {
            sheet.getRange(blockStart + f + 1, col + 1).setValue(updates[field]);
          }
        }
        
        // আপডেটেড ডেটা রিটার্ন করুন
        var result = {};
        for (var f2 = 0; f2 < MONTHLY_FIELDS.length; f2++) {
          var fName = MONTHLY_FIELDS[f2];
          result[fName] = (updates[fName] !== undefined && fName !== "id" && fName !== "memberId") 
            ? updates[fName] 
            : allData[blockStart + f2][col];
        }
        return result;
      }
    }
  }
  
  throw new Error("ডাটা পাওয়া যায়নি");
}

// শিট থেকে ডাটা পড়া - নমিনি তথ্য অবজেক্ট হিসেবে রিটার্ন
function sheetToArray(sheetName) {
  // monthly_dues এর জন্য কলাম-ভিত্তিক ফাংশন ব্যবহার করুন
  if (sheetName === "monthly_dues") {
    return getMonthlyDuesColumnBased();
  }
  
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  return data.map(function(row) {
    var obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });
    // নমিনি ফিল্ডগুলো একটি অবজেক্টে রূপান্তর (members শিটের জন্য)
    if (sheetName === "members") {
      obj.nominee = {
        name: obj.nomineeName || "",
        phone: obj.nomineePhone || "",
        nidCard: obj.nomineeNid || "",
        relationship: obj.nomineeRelationship || ""
      };
      delete obj.nomineeName;
      delete obj.nomineePhone;
      delete obj.nomineeNid;
      delete obj.nomineeRelationship;
    }
    // annual_dues এবং special_dues এর payments JSON পার্স
    if ((sheetName === "annual_dues" || sheetName === "special_dues") && obj.payments) {
      try {
        obj.payments = JSON.parse(String(obj.payments));
      } catch(e) { obj.payments = []; }
    }
    // groups এর monthlyRates JSON পার্স
    if (sheetName === "groups" && obj.monthlyRates) {
      try {
        obj.monthlyRates = JSON.parse(String(obj.monthlyRates));
      } catch(e) { obj.monthlyRates = []; }
    }
    return obj;
  });
}

// POST হ্যান্ডলার (মেইন)
function doPost(e) {
  try {
    initSheets();
    var body = JSON.parse(e.postData.contents);
    var action = body.action;
    var result;

    switch (action) {
      case "login": result = handleLogin(body.username, body.password); break;
      case "getMembers": result = sheetToArray("members"); break;
      case "getMember": result = sheetToArray("members").find(function(m) { return m.id === body.id; }); break;
      case "addMember": result = handleAddMember(body.member); break;
      case "updateMember": result = handleUpdateMember(body.id, body.member); break;
      case "uploadFile": result = handleUploadFile(body.base64Data, body.fileName, body.mimeType, body.memberId, body.fileType); break;
      case "getMonthlyDues": result = getMonthlyDuesColumnBased(body.memberId); break;
      case "addMonthlyDue": result = addMonthlyDueColumnBased(body.due); break;
      case "updateMonthlyDue": result = updateMonthlyDueColumnBased(body.id, body.due); break;
      case "getAnnualDues": result = filterByMember("annual_dues", body.memberId); break;
      case "addAnnualDue": result = handleAddRow("annual_dues", body.due); break;
      case "updateAnnualDue": result = handleUpdateRow("annual_dues", body.id, body.due); break;
      case "getSpecialDues": result = filterByMember("special_dues", body.memberId); break;
      case "addSpecialDue": result = handleAddRow("special_dues", body.due); break;
      case "updateSpecialDue": result = handleUpdateRow("special_dues", body.id, body.due); break;
      case "getExpenses": result = sheetToArray("expenses"); break;
      case "addExpense": result = handleAddRow("expenses", body.expense); break;
      case "getInvestments": result = getInvestmentsWithPayments(); break;
      case "addInvestment": result = handleAddRow("investments", body.investment); break;
      case "updateInvestment": result = handleUpdateRow("investments", body.id, body.investment); break;
      case "addInvestmentPayment": result = handleAddInvestmentPayment(body.investmentId, body.payment); break;
      case "getSettings": result = handleGetSettings(); break;
      case "getMemberSummary": result = handleMemberSummary(body.memberId); break;
      case "getFinanceSummary": result = handleFinanceSummary(); break;
      case "getGroups": result = sheetToArray("groups"); break;
      case "addGroup": result = handleAddGroup(body.group); break;
      case "updateGroup": result = handleUpdateRow("groups", body.id, body.group); break;
      case "deleteGroup": result = handleDeleteRow("groups", body.id); break;
      case "addAnnualDuePayment": result = handleAddAnnualDuePayment(body.dueId, body.payment); break;
      case "addSpecialDuePayment": result = handleAddSpecialDuePayment(body.dueId, body.payment); break;
      case "getSpecialDueDefinitions": result = sheetToArray("special_due_definitions"); break;
      case "addSpecialDueDefinition": result = handleAddSpecialDueDefinition(body.definition); break;
      case "deleteSpecialDueDefinition": result = handleDeleteRow("special_due_definitions", body.id); break;
      case "getNotifications": result = sheetToArray("notifications"); break;
      case "sendNotification": result = handleSendNotification(body.notification); break;
      case "markNotificationRead": result = handleMarkNotificationRead(body.notificationId, body.memberId); break;
      case "dismissNotification": result = handleDismissNotification(body.notificationId, body.memberId); break;
      case "deleteNotification": result = handleDeleteRow("notifications", body.notificationId); break;
      case "subscribePush": result = handleSubscribePush(body); break;
      case "unsubscribePush": result = handleUnsubscribePush(body); break;
      case "getPushSubscriptions": result = handleGetPushSubscriptions(body); break;
      case "sendPush": result = handleSendPushNotifications(body); break;
      case "getPaymentRecords": result = handleGetPaymentRecords(body.memberId); break;
      case "addPaymentRecord": result = handleAddPaymentRecord(body.record); break;
      case "deletePaymentRecord": result = handleDeletePaymentRecord(body.id); break;
      case "reverseMonthlyDues": result = handleReverseMonthlyDues(body.memberId, body.months); break;
      case "reverseAnnualDuePayment": result = handleReverseAnnualDuePayment(body.memberId, body.amount, body.receiptNumber); break;
      case "reverseSpecialDuePayment": result = handleReverseSpecialDuePayment(body.memberId, body.title, body.amount, body.receiptNumber); break;
       case "getBankTransactions": result = sheetToArray("bank_transactions"); break;
       case "addBankTransaction": result = handleAddBankTransaction(body.transaction); break;
       case "approveBankTransaction": result = handleApproveBankTransaction(body.id); break;
       case "deleteBankTransaction": result = handleDeleteRow("bank_transactions", body.id); break;
      case "getDashboardSummary": result = handleDashboardSummary(); break;
      case "getPaymentRequests": result = handleGetPaymentRequests(body.memberId); break;
      case "addPaymentRequest": result = handleAddPaymentRequest(body.request); break;
      case "approvePaymentRequest": result = handleApprovePaymentRequest(body.id, body.data); break;
      case "rejectPaymentRequest": result = handleRejectPaymentRequest(body.id, body.data); break;
      case "lookupReceipt": result = handleLookupReceipt(body.receiptNumber); break;
      case "getSmsSettings": result = handleGetSmsSettings(); break;
      case "saveSmsSettings": result = handleSaveSmsSettings(body.config); break;
      case "sendTestSms": result = handleSendTestSms(body.phone); break;
      case "getWithdrawals": result = handleGetWithdrawals(body.memberId); break;
      case "addWithdrawal": result = handleAddWithdrawal(body.withdrawal); break;
      // ===== ব্যানার =====
      case "getBanners": result = handleGetBanners(); break;
      case "addBanner": result = handleAddBanner(body.banner); break;
      case "updateBanner": result = handleUpdateBanner(body.id, body.updates); break;
      case "deleteBanner": result = handleDeleteRow("banners", body.id); break;
      // ===== সার্ভার → Sheets সিঙ্ক হ্যান্ডলার =====
      case "syncMembers": result = handleSyncMembers(body.members); break;
      case "syncGroups": result = handleSyncGroups(body.groups); break;
      case "syncMonthlyDues": result = handleSyncMonthlyDues(body.dues); break;
      case "syncAnnualDues": result = handleSyncAnnualDues(body.dues); break;
      case "syncSpecialDues": result = handleSyncSpecialDues(body.dues); break;
      case "syncExpenses": result = handleSyncExpenses(body.expenses); break;
      case "syncInvestments": result = handleSyncInvestments(body.investments); break;
      case "syncPaymentRecords": result = handleSyncPaymentRecords(body.records); break;
      case "syncPaymentRequests": result = handleSyncPaymentRequests(body.requests); break;
      case "syncNotifications": result = handleSyncNotifications(body.notifications); break;
      case "syncWithdrawals": result = handleSyncWithdrawals(body.withdrawals); break;
      case "syncSpecialDueDefinitions": result = handleSyncSpecialDueDefinitions(body.definitions); break;
      case "syncBankTransactions": result = handleSyncBankTransactions(body.transactions); break;
      case "syncBanners": result = handleSyncBanners(body.banners); break;
      default: throw new Error("Unknown action: " + action);
    }

    return ContentService.createTextOutput(JSON.stringify({ result: result }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// GET হ্যান্ডলার (টেস্ট)
function doGet(e) {
  initSheets();
  return ContentService.createTextOutput(JSON.stringify({ status: "ok", message: "সমিতি ম্যানেজার API চালু আছে" }))
    .setMimeType(ContentService.MimeType.JSON);
}

// ===== লগইন - memberId, username বা phone দিয়ে লগইন =====
function handleLogin(username, password) {
  var members = sheetToArray("members");
  var member = members.find(function(m) {
    var matchUser = (
      String(m.username) === String(username) || 
      String(m.phone) === String(username) || 
      String(m.memberId) === String(username)
    );
    return matchUser && String(m.password) === String(password);
  });
  if (member) {
    var safeMember = JSON.parse(JSON.stringify(member));
    delete safeMember.password;
    return { success: true, member: safeMember };
  }
  return { success: false, error: "ভুল ইউজারনেম বা পাসওয়ার্ড" };
}

// ===== সদস্য যোগ =====
function handleAddMember(member) {
  var sheet = getSpreadsheet().getSheetByName("members");
  var id = generateId();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  var flatMember = JSON.parse(JSON.stringify(member));
  if (flatMember.nominee) {
    flatMember.nomineeName = flatMember.nominee.name || "";
    flatMember.nomineePhone = flatMember.nominee.phone || "";
    flatMember.nomineeNid = flatMember.nominee.nidCard || "";
    flatMember.nomineeRelationship = flatMember.nominee.relationship || "";
    delete flatMember.nominee;
  }
  
  var row = headers.map(function(h) {
    if (h === "id") return id;
    return flatMember[h] !== undefined ? flatMember[h] : "";
  });
  sheet.appendRow(row);
  member.id = id;
  return member;
}

// ===== সদস্য আপডেট =====
function handleUpdateMember(id, updates) {
  var sheet = getSpreadsheet().getSheetByName("members");
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  
  var member = null;
  var rowIndex = -1;
  
  for (var i = 0; i < data.length; i++) {
    if (data[i][headers.indexOf("id")] === id) {
      member = data[i];
      rowIndex = i;
      break;
    }
  }
  
  if (!member) throw new Error("সদস্য পাওয়া যায়নি");
  
  var oldGroup = member[headers.indexOf("group")];
  var newGroup = updates.group !== undefined ? updates.group : oldGroup;
  
  // আপডেট করুন
  for (var h in updates) {
    var colIdx = headers.indexOf(h);
    if (colIdx !== -1) {
      sheet.getRange(rowIndex + 2, colIdx + 1).setValue(updates[h]);
    }
  }
  
  // যদি দল পরিবর্তন হয়েছে, monthly_dues শিট আপডেট করুন
  if (oldGroup !== newGroup) {
    updateMonthlyDuesOnGroupChange(id, oldGroup, newGroup);
  }
  
  // মাইগ্রেশন চেক
  var settingsSheet = getSpreadsheet().getSheetByName("settings");
  if (!settingsSheet.getRange("B2").getValue()) {
    migrateMonthlyDuesToColumnBased();
    settingsSheet.getRange("B2").setValue(true);
  }
  
  return getMember(id);
}

// দল পরিবর্তনের সময় monthly_dues আপডেট করুন
function updateMonthlyDuesOnGroupChange(memberId, oldGroup, newGroup) {
  var memberData = getMember(memberId);
  var groupsData = sheetToArray("groups");
  
  // নতুন দলের স্টার্টডেট খুঁজুন
  var newGroupData = groupsData.find(function(g) { return g.name === newGroup; });
  if (!newGroupData) return;
  
  var newGroupStartDate = new Date(newGroupData.startDate);
  var today = new Date();
  
  // নতুন দল থেকে শুরু হয়ে আজ পর্যন্ত মাসের জন্য কলাম তৈরি করুন
  var monthsToAdd = [];
  var currentMonth = new Date(newGroupStartDate);
  
  while (currentMonth <= today) {
    monthsToAdd.push(currentMonth.toISOString().split("T")[0].substring(0, 7));
    currentMonth.setMonth(currentMonth.getMonth() + 1);
  }
  
  // monthly_dues শিটে সেই মাসের কলাম যুক্ত করুন
  var duesSheet = getSpreadsheet().getSheetByName("monthly_dues");
  var duesHeaders = duesSheet.getRange(1, 1, 1, duesSheet.getLastColumn()).getValues()[0];
  
  var memberStartRow = findMemberRowInDues(memberId);
  if (memberStartRow === -1) {
    // নতুন সদস্য, 8টি সারি যুক্ত করুন
    insertMemberInMonthlyDues(memberId, monthsToAdd);
  } else {
    // বিদ্যমান সদস্য, মাসের কলাম যুক্ত করুন
    monthsToAdd.forEach(function(month) {
      var colIndex = duesHeaders.indexOf(month);
      if (colIndex === -1) {
        // কলাম নেই, তৈরি করুন
        var newColIndex = duesSheet.getLastColumn() + 1;
        duesSheet.getRange(1, newColIndex).setValue(month);
      }
    });
  }
}

// member_id দ্বারা সদস্য সারি খুঁজুন
function findMemberRowInDues(memberId) {
  var duesSheet = getSpreadsheet().getSheetByName("monthly_dues");
  var MONTHLY_FIELDS = ["memberId", "id", "month", "amount", "status", "paidDate", "receiver", "receiptUrl"];
  var data = duesSheet.getRange(1, 1, duesSheet.getLastRow(), duesSheet.getLastColumn()).getValues();
  
  for (var i = 0; i < data.length; i++) {
    if (data[i][0] === memberId) {
      return i + 1; // 1-indexed row number
    }
  }
  return -1;
}

// monthly_dues এ নতুন সদস্য যুক্ত করুন
function insertMemberInMonthlyDues(memberId, months) {
  var duesSheet = getSpreadsheet().getSheetByName("monthly_dues");
  var MONTHLY_FIELDS = ["memberId", "id", "month", "amount", "status", "paidDate", "receiver", "receiptUrl"];
  
  var nextRow = duesSheet.getLastRow() + 1;
  var newRowCount = Math.min(8, MONTHLY_FIELDS.length);
  
  // 8টি সারি যুক্ত করুন
  for (var i = 0; i < newRowCount; i++) {
    duesSheet.getRange(nextRow + i, 1).setValue(memberId);
    duesSheet.getRange(nextRow + i, 2).setValue(MONTHLY_FIELDS[i]);
  }
  
  // মাসের কলাম যুক্ত করুন
  var startCol = 3;
  months.forEach(function(month, idx) {
    duesSheet.getRange(1, startCol + idx).setValue(month);
  });
}
// ===== মেম্বার ফিল্টার =====
function filterByMember(sheetName, memberId) {
  if (sheetName === "monthly_dues") {
    return getMonthlyDuesColumnBased(memberId);
  }
  if (sheetName === "annual_dues" || sheetName === "special_dues") {
    return readDuesWithPayments(sheetName, memberId);
  }
  var all = sheetToArray(sheetName);
  if (!memberId) return all;
  return all.filter(function(r) { return r.memberId === memberId; });
}

// ===== জেনেরিক রো যোগ =====
function handleAddRow(sheetName, data) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  var id = generateId();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  var row = headers.map(function(h) {
    if (h === "id") return id;
    if (h === "payments" && data[h]) return JSON.stringify(data[h]);
    return data[h] !== undefined ? data[h] : "";
  });
  sheet.appendRow(row);
  data.id = id;
  return data;
}

// ===== জেনেরিক রো আপডেট =====
function handleUpdateRow(sheetName, id, updates) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error("ডাটা পাওয়া যায়নি");
  
  var data = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  var idCol = headers.indexOf("id");
  
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idCol]) === String(id)) {
      for (var h in updates) {
        var colIdx = headers.indexOf(h);
        if (colIdx !== -1 && h !== "id") {
          var val = updates[h];
          if ((h === "payments" || h === "monthlyRates") && typeof val === "object") val = JSON.stringify(val);
          sheet.getRange(i + 2, colIdx + 1).setValue(val);
        }
      }
      // Return updated data
      var result = {};
      headers.forEach(function(header, idx) {
        result[header] = (updates[header] !== undefined && header !== "id") ? updates[header] : data[i][idx];
      });
      return result;
    }
  }
  throw new Error("ডাটা পাওয়া যায়নি");
}

// ===== এককালীন চাঁদা পেমেন্ট যোগ (কলাম-ভিত্তিক) =====
function handleAddAnnualDuePayment(dueId, payment) {
  var sheet = getSpreadsheet().getSheetByName("annual_dues");
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error("ডাটা পাওয়া যায়নি");
  
  var data = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  var idCol = headers.indexOf("id");
  var amountCol = headers.indexOf("amount");
  
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idCol]) !== String(dueId)) continue;
    
    var existingPayments = readPaymentsFromColumns(data[i], headers);
    
    // JSON fallback migration
    var paymentsCol = headers.indexOf("payments");
    if (existingPayments.length === 0 && paymentsCol !== -1 && data[i][paymentsCol]) {
      try {
        var parsed = JSON.parse(String(data[i][paymentsCol]));
        if (Array.isArray(parsed) && parsed.length > 0) {
          for (var p = 0; p < parsed.length; p++) {
            writePaymentToColumns(sheet, i + 2, headers, parsed[p], p + 1);
            headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
          }
          existingPayments = parsed;
          sheet.getRange(i + 2, paymentsCol + 1).setValue("");
        }
      } catch(e) {}
    }
    
    // Legacy amount recovery
    var existingAmount = amountCol !== -1 ? Number(data[i][amountCol]) || 0 : 0;
    if (existingPayments.length === 0 && existingAmount > 0) {
      writePaymentToColumns(sheet, i + 2, headers, {
        amount: existingAmount,
        paidDate: data[i][headers.indexOf("paidDate")] || "",
        receiver: data[i][headers.indexOf("receiver")] || "",
        receiptNumber: "",
        receiptUrl: data[i][headers.indexOf("receiptUrl")] || ""
      }, 1);
      headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      existingPayments = [{ amount: existingAmount }];
    }
    
    // Write new payment
    var nextIdx = existingPayments.length + 1;
    writePaymentToColumns(sheet, i + 2, headers, {
      amount: Number(payment.amount),
      paidDate: payment.paidDate || "",
      receiver: payment.receiver || "",
      receiptNumber: payment.receiptNumber || "",
      receiptUrl: payment.receiptUrl || ""
    }, nextIdx);
    headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    
    // Recalculate
    var updatedRow = sheet.getRange(i + 2, 1, 1, sheet.getLastColumn()).getValues()[0];
    var allPayments = readPaymentsFromColumns(updatedRow, headers);
    var totalPaid = allPayments.reduce(function(sum, p) { return sum + Number(p.amount); }, 0);
    
    if (amountCol !== -1) sheet.getRange(i + 2, amountCol + 1).setValue(totalPaid);
    
    var totalAmountCol = headers.indexOf("totalAmount");
    var totalTarget = totalAmountCol !== -1 ? Number(data[i][totalAmountCol]) : 0;
    var statusCol = headers.indexOf("status");
    if (statusCol !== -1) {
      sheet.getRange(i + 2, statusCol + 1).setValue(
        totalPaid >= totalTarget && totalTarget > 0 ? "paid" : totalPaid > 0 ? "partial" : "unpaid"
      );
    }
    
    var paidDateCol = headers.indexOf("paidDate");
    if (paidDateCol !== -1) sheet.getRange(i + 2, paidDateCol + 1).setValue(payment.paidDate || "");
    
    var result = {};
    for (var h = 0; h < headers.length; h++) {
      if (String(headers[h]).match(/^p\d+_/)) continue;
      if (headers[h] === "payments") continue;
      result[headers[h]] = sheet.getRange(i + 2, h + 1).getValue();
    }
    result.payments = allPayments;
    result.amount = totalPaid;
    return result;
  }
  throw new Error("ডাটা পাওয়া যায়নি");
}

// ===== মেম্বার তথ্য পড়া =====
function getMember(id) {
  var members = sheetToArray("members");
  return members.find(function(m) { return m.id === id; });
}

// ===== সেটিংস =====
function handleGetSettings() {
  var data = sheetToArray("settings");
  var settings = {};
  data.forEach(function(row) { settings[row.key] = row.value; });
  return settings;
}

// ===== সদস্য সামারি =====
function handleMemberSummary(memberId) {
  var monthly = getMonthlyDuesColumnBased(memberId);
  var annual = filterByMember("annual_dues", memberId);
  var special = filterByMember("special_dues", memberId);
  
  var paidMonthly = monthly.filter(function(m) { return m.status === "paid"; });
  var totalAnnual = annual.filter(function(a) { return a.status === "paid"; }).reduce(function(sum, a) { return sum + Number(a.amount); }, 0);
  var totalSpecial = special.filter(function(s) { return s.status === "paid"; }).reduce(function(sum, s) { return sum + Number(s.amount); }, 0);
  var monthlyTotal = paidMonthly.reduce(function(sum, m) { return sum + Number(m.amount); }, 0);
  
  return {
    totalMonthly: monthly.length,
    paidMonthly: paidMonthly.length,
    totalAnnual: totalAnnual,
    totalSpecial: totalSpecial,
    grandTotal: monthlyTotal + totalAnnual + totalSpecial
  };
}

// ===== আর্থিক সামারি =====
function handleFinanceSummary() {
  var members = sheetToArray("members");
  var monthly = getMonthlyDuesColumnBased();
  var annual = readDuesWithPayments("annual_dues");
  var special = readDuesWithPayments("special_dues");
  var expenses = sheetToArray("expenses");
  var investments = getInvestmentsWithPayments();
  var bankTxns = sheetToArray("bank_transactions");
  
  // মোট আয় (paid শুধু)
  var totalIncome = 0;
  monthly.filter(function(m) { return m.status === "paid"; }).forEach(function(m) { totalIncome += Number(m.amount) || 0; });
  
  // annual ও special এর ক্ষেত্রে payments থেকে মোট paid হিসাব
  annual.forEach(function(a) {
    var payments = a.payments || [];
    if (payments.length > 0) {
      payments.forEach(function(p) { totalIncome += Number(p.amount) || 0; });
    } else {
      totalIncome += Number(a.amount) || 0;
    }
  });
  special.forEach(function(s) {
    var payments = s.payments || [];
    if (payments.length > 0) {
      payments.forEach(function(p) { totalIncome += Number(p.amount) || 0; });
    } else {
      totalIncome += Number(s.amount) || 0;
    }
  });
  
  var totalExpense = 0;
  expenses.forEach(function(e) { totalExpense += Number(e.amount) || 0; });
  
  var totalInvestment = 0;
  var totalReturn = 0;
  investments.forEach(function(inv) { 
    totalInvestment += Number(inv.amount) || 0; 
    // সকল পেমেন্ট (আদায়/ফেরত) — সবসময় totalPaid ব্যবহার
    totalReturn += Number(inv.totalPaid) || 0;
  });
  
  // ব্যাংক ব্যালেন্স (জমা - উত্তোলন)
  var bankBalance = 0;
  bankTxns.forEach(function(t) {
    if (t.type === "deposit") bankBalance += Number(t.amount) || 0;
    else if (t.type === "withdrawal") bankBalance -= Number(t.amount) || 0;
  });
  
  // সদস্য উত্তোলন মোট
  var withdrawals = sheetToArray("withdrawals");
  var totalWithdrawals = 0;
  withdrawals.forEach(function(w) { totalWithdrawals += Number(w.amount) || 0; });
  
  var netBalance = totalIncome - totalExpense - totalInvestment + totalReturn - totalWithdrawals;
  var cashInHand = netBalance - bankBalance;
  if (cashInHand < 0) cashInHand = 0;
  
  return {
    totalBalance: netBalance,
    cashInHand: cashInHand,
    bankBalance: bankBalance,
    totalIncome: totalIncome,
    totalExpense: totalExpense,
    totalInvestment: totalInvestment,
    totalReturn: totalReturn,
    totalWithdrawals: totalWithdrawals,
    recentTransactions: []
  };
}

// ===== ড্যাশবোর্ড সামারি (অ্যাডমিনিস্ট্রেটরের জন্য) =====
function handleDashboardSummary() {
  var members = sheetToArray("members");
  var settings = handleGetSettings();
  var groups = sheetToArray("groups");
  var monthlyAmount = Number(settings.monthlyAmount) || 500;
  
  // অ্যাডমিনিস্ট্রেটর বাদে শুধু সদস্য ও অ্যাডমিন
  var activeMembers = members.filter(function(m) { 
    return m.role !== "administrator" && String(m.active) !== "false"; 
  });
  var totalMembers = activeMembers.length;
  
  var monthly = getMonthlyDuesColumnBased();
  var annual = readDuesWithPayments("annual_dues");
  var special = readDuesWithPayments("special_dues");
  var expenses = sheetToArray("expenses");
  var investments = getInvestmentsWithPayments();
  var bankTxns = sheetToArray("bank_transactions");
  var specialDefs = sheetToArray("special_due_definitions");
  
  // মোট জমা (সকল সদস্যের পেমেন্ট) — আলাদা আলাদা
  var monthlyCollected = 0;
  var annualCollected = 0;
  var specialCollected = 0;
  monthly.filter(function(m) { return m.status === "paid"; }).forEach(function(m) { monthlyCollected += Number(m.amount) || 0; });
  annual.forEach(function(a) {
    var payments = a.payments || [];
    if (payments.length > 0) {
      payments.forEach(function(p) { annualCollected += Number(p.amount) || 0; });
    } else {
      annualCollected += Number(a.amount) || 0;
    }
  });
  special.forEach(function(s) {
    var payments = s.payments || [];
    if (payments.length > 0) {
      payments.forEach(function(p) { specialCollected += Number(p.amount) || 0; });
    } else {
      specialCollected += Number(s.amount) || 0;
    }
  });
  var totalCollected = monthlyCollected + annualCollected + specialCollected;
  
  // মোট খরচ
  var totalExpense = 0;
  expenses.forEach(function(e) { totalExpense += Number(e.amount) || 0; });
  
  // ব্যাংক ব্যালেন্স
  var bankBalance = 0;
  bankTxns.forEach(function(t) {
    if (t.type === "deposit") bankBalance += Number(t.amount) || 0;
    else if (t.type === "withdrawal") bankBalance -= Number(t.amount) || 0;
  });
  
  // মোট ইনভেস্টমেন্ট
  var totalInvestment = 0;
  investments.forEach(function(inv) { totalInvestment += Number(inv.amount) || 0; });
  
  // বকেয়া হিসাব - প্রতিটি সদস্যের জন্য
  var totalDue = 0;
  var membersFullyPaid = 0;
  var membersPartialPaid = 0;
  var membersUnpaid = 0;
  
  activeMembers.forEach(function(member) {
    var memberDue = 0;
    
    // মাসিক বকেয়া - গ্রুপ রেট ভিত্তিক
    var memberMonthly = monthly.filter(function(m) { return m.memberId === member.id || m.memberId === member.memberId; });
    var unpaidMonths = memberMonthly.filter(function(m) { return m.status === "unpaid"; });
    // প্রতি unpaid মাসের জন্য সেই মাসের নির্ধারিত রেট ব্যবহার
    var memberGroup = groups.find(function(g) { return g.name === member.group; });
    unpaidMonths.forEach(function(m) {
      var rate = monthlyAmount; // fallback
      if (memberGroup && memberGroup.monthlyRates && Array.isArray(memberGroup.monthlyRates)) {
        rate = getMonthlyRateForMonth(m.month, memberGroup.monthlyRates) || monthlyAmount;
      }
      memberDue += rate;
    });
    
    // বাৎসরিক বকেয়া - payments থেকে সঠিক paid হিসাব
    var memberAnnual = annual.filter(function(a) { return a.memberId === member.id || a.memberId === member.memberId; });
    memberAnnual.forEach(function(a) {
      var total = Number(a.totalAmount) || 0;
      var paid = 0;
      if (a.payments && Array.isArray(a.payments) && a.payments.length > 0) {
        a.payments.forEach(function(p) { paid += Number(p.amount) || 0; });
      } else {
        paid = Number(a.amount) || 0;
      }
      if (total > paid) memberDue += (total - paid);
    });
    
    // বিশেষ চাঁদা বকেয়া - payments থেকে সঠিক paid হিসাব
    var memberSpecial = special.filter(function(s) { return s.memberId === member.id || s.memberId === member.memberId; });
    memberSpecial.forEach(function(s) {
      var total = Number(s.totalAmount) || 0;
      var paid = 0;
      if (s.payments && Array.isArray(s.payments) && s.payments.length > 0) {
        s.payments.forEach(function(p) { paid += Number(p.amount) || 0; });
      } else {
        paid = Number(s.amount) || 0;
      }
      if (total > paid) memberDue += (total - paid);
    });
    
    totalDue += memberDue;
    
    if (memberDue === 0 && (memberMonthly.length > 0 || memberAnnual.length > 0)) {
      membersFullyPaid++;
    } else if (memberDue > 0 && (memberMonthly.some(function(m) { return m.status === "paid"; }) || memberAnnual.some(function(a) { return Number(a.amount) > 0; }))) {
      membersPartialPaid++;
    } else {
      membersUnpaid++;
    }
  });
  
  // মোট আদায়/ফেরত (ইনভেস্টমেন্ট থেকে) — সবসময় totalPaid ব্যবহার
  var totalReturn = 0;
  investments.forEach(function(inv) {
    totalReturn += Number(inv.totalPaid) || 0;
  });
  
  // বিনিয়োগ লাভ ও ক্ষতি
  var investmentProfit = 0;
  var investmentLoss = 0;
  investments.forEach(function(inv) {
    investmentProfit += Number(inv.profitAmount) || 0;
    investmentLoss += Number(inv.lossAmount) || 0;
  });
  
  // বিনিয়োগে বর্তমানে আটকে আছে
  var currentInvestmentLocked = Math.max(0, totalInvestment - totalReturn);
  
  // সদস্য উত্তোলন মোট
  var withdrawals = sheetToArray("withdrawals");
  var totalWithdrawals = 0;
  withdrawals.forEach(function(w) { totalWithdrawals += Number(w.amount) || 0; });
  
  // অ্যাডমিনদের হাতে নগদ (আদায়/ফেরত সহ, উত্তোলন বাদ)
  var netBalance = totalCollected - totalExpense - totalInvestment + totalReturn - totalWithdrawals;
  var adminCash = netBalance - bankBalance;
  if (adminCash < 0) adminCash = 0;
  
  // সদস্য অ্যাড ফি
  var totalAddFee = 0;
  members.forEach(function(m) { totalAddFee += Number(m.addFee) || 0; });
  
  return {
    totalMembers: totalMembers,
    totalCollected: totalCollected,
    monthlyCollected: monthlyCollected,
    annualCollected: annualCollected,
    specialCollected: specialCollected,
    totalExpense: totalExpense,
    bankBalance: bankBalance,
    totalDue: totalDue,
    adminCash: adminCash,
    totalInvestment: totalInvestment,
    totalReturn: totalReturn,
    totalWithdrawals: totalWithdrawals,
    investmentProfit: investmentProfit,
    investmentLoss: investmentLoss,
    currentInvestmentLocked: currentInvestmentLocked,
    totalAddFee: totalAddFee,
    membersFullyPaid: membersFullyPaid,
    membersPartialPaid: membersPartialPaid,
    membersUnpaid: membersUnpaid
  };
}

// ===== ব্যাংক লেনদেন =====
function handleAddBankTransaction(txn) {
  var sheet = getOrCreateSheet("bank_transactions", ["id", "type", "amount", "date", "description", "receiptUrl", "bankName", "accountInfo", "recordedBy", "adminId", "status", "createdAt"]);
  var id = generateId();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = {
    id: id,
    type: txn.type || "deposit",
    amount: Number(txn.amount) || 0,
    date: txn.date || new Date().toISOString().split("T")[0],
    description: txn.description || "",
    receiptUrl: txn.receiptUrl || "",
    bankName: txn.bankName || "",
    accountInfo: txn.accountInfo || "",
    recordedBy: txn.recordedBy || "",
    adminId: txn.adminId || "",
    status: "pending",
    createdAt: new Date().toISOString()
  };
  var row = headers.map(function(h) { return data[h] !== undefined ? data[h] : ""; });
  sheet.appendRow(row);
  return data;
}

// ===== ব্যাংক লেনদেন অনুমোদন করুন =====
function handleApproveBankTransaction(id) {
  return handleUpdateRow("bank_transactions", id, { status: "confirmed" });
}

// ===== ফাইল আপলোড - Google Drive এ সংরক্ষণ =====
function handleUploadFile(base64Data, fileName, mimeType, memberId, fileType) {
  var rootFolderName = "সমিতি ম্যানেজার ফাইল";
  var folders = DriveApp.getFoldersByName(rootFolderName);
  var rootFolder = folders.hasNext() ? folders.next() : DriveApp.createFolder(rootFolderName);
  
  var memberFolderName = "সদস্য-" + memberId;
  var memberFolders = rootFolder.getFoldersByName(memberFolderName);
  var memberFolder = memberFolders.hasNext() ? memberFolders.next() : rootFolder.createFolder(memberFolderName);
  
  var blob = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, fileName);
  var file = memberFolder.createFile(blob);
  
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  
  var fileId = file.getId();
  var url = "https://drive.google.com/uc?id=" + fileId;
  
  return { url: url, fileId: fileId };
}

// ===== দল/গ্রুপ যোগ =====
function handleAddGroup(groupData) {
  var sheet = getSpreadsheet().getSheetByName("groups");
  var id = generateId();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  var data = {
    id: id,
    name: groupData.name || "",
    startDate: groupData.startDate || "",
    description: groupData.description || "",
    annualDueAmount: Number(groupData.annualDueAmount) || 0,
    monthlyRates: groupData.monthlyRates ? JSON.stringify(groupData.monthlyRates) : "[]",
    createdAt: new Date().toISOString().split("T")[0]
  };
  
  var row = headers.map(function(h) { return data[h] !== undefined ? data[h] : ""; });
  sheet.appendRow(row);
  
  // গ্রুপের জন্য monthly_dues শিটে সদস্যদের মাস জেনারেট
  generateMonthlyColumnsForGroup(data);
  
  return data;
}

// ===== গ্রুপের start date থেকে বর্তমান মাস পর্যন্ত কলাম জেনারেট =====
function generateMonthlyColumnsForGroup(group) {
  if (!group.startDate) return;
  
  var members = sheetToArray("members").filter(function(m) {
    return String(m.group) === String(group.name);
  });
  
  if (members.length === 0) return;
  
  var startDate = new Date(group.startDate);
  var now = new Date();
  var months = [];
  
  var current = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  while (current <= now) {
    var banglaMonths = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
    months.push(banglaMonths[current.getMonth()] + " " + current.getFullYear());
    current.setMonth(current.getMonth() + 1);
  }
  
  // সেটিংস থেকে মাসিক অ্যামাউন্ট
  var settings = handleGetSettings();
  var monthlyAmount = Number(settings.monthlyAmount) || 500;
  
  // প্রতিটি সদস্যের জন্য মাসগুলো যোগ করুন (যেগুলো আগে নেই)
  for (var i = 0; i < members.length; i++) {
    var memberId = members[i].memberId || members[i].id;
    var existingDues = getMonthlyDuesColumnBased(memberId);
    var existingMonths = existingDues.map(function(d) { return String(d.month); });
    
    for (var j = 0; j < months.length; j++) {
      if (existingMonths.indexOf(months[j]) === -1) {
        addMonthlyDueColumnBased({
          memberId: memberId,
          month: months[j],
          amount: monthlyAmount,
          status: "unpaid",
          paidDate: "",
          receiver: "",
          receiptUrl: ""
        });
      }
    }
  }
}

// ===== জেনেরিক রো ডিলিট =====
function handleDeleteRow(sheetName, id) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var idCol = headers.indexOf("id");
  
  for (var i = 0; i < data.length; i++) {
    if (data[i][idCol] === id) {
      sheet.deleteRow(i + 2);
      return { success: true };
    }
  }
  throw new Error("ডাটা পাওয়া যায়নি");
}

// ===== বিশেষ চাঁদা পেমেন্ট যোগ (কলাম-ভিত্তিক) =====
function handleAddSpecialDuePayment(dueId, payment) {
  var sheet = getSpreadsheet().getSheetByName("special_dues");
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error("ডাটা পাওয়া যায়নি");
  
  var data = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  var idCol = headers.indexOf("id");
  var amountCol = headers.indexOf("amount");
  
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idCol]) !== String(dueId)) continue;
    
    var existingPayments = readPaymentsFromColumns(data[i], headers);
    
    var paymentsCol = headers.indexOf("payments");
    if (existingPayments.length === 0 && paymentsCol !== -1 && data[i][paymentsCol]) {
      try {
        var parsed = JSON.parse(String(data[i][paymentsCol]));
        if (Array.isArray(parsed) && parsed.length > 0) {
          for (var p = 0; p < parsed.length; p++) {
            writePaymentToColumns(sheet, i + 2, headers, parsed[p], p + 1);
            headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
          }
          existingPayments = parsed;
          sheet.getRange(i + 2, paymentsCol + 1).setValue("");
        }
      } catch(e) {}
    }
    
    var existingAmount = amountCol !== -1 ? Number(data[i][amountCol]) || 0 : 0;
    if (existingPayments.length === 0 && existingAmount > 0) {
      writePaymentToColumns(sheet, i + 2, headers, {
        amount: existingAmount,
        paidDate: data[i][headers.indexOf("paidDate")] || "",
        receiver: data[i][headers.indexOf("receiver")] || "",
        receiptNumber: "",
        receiptUrl: data[i][headers.indexOf("receiptUrl")] || ""
      }, 1);
      headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      existingPayments = [{ amount: existingAmount }];
    }
    
    var nextIdx = existingPayments.length + 1;
    writePaymentToColumns(sheet, i + 2, headers, {
      amount: Number(payment.amount),
      paidDate: payment.paidDate || "",
      receiver: payment.receiver || "",
      receiptNumber: payment.receiptNumber || "",
      receiptUrl: payment.receiptUrl || ""
    }, nextIdx);
    headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    
    var updatedRow = sheet.getRange(i + 2, 1, 1, sheet.getLastColumn()).getValues()[0];
    var allPayments = readPaymentsFromColumns(updatedRow, headers);
    var totalPaid = allPayments.reduce(function(sum, p) { return sum + Number(p.amount); }, 0);
    
    if (amountCol !== -1) sheet.getRange(i + 2, amountCol + 1).setValue(totalPaid);
    
    var totalAmountCol = headers.indexOf("totalAmount");
    var totalTarget = totalAmountCol !== -1 ? Number(data[i][totalAmountCol]) : 0;
    var statusCol = headers.indexOf("status");
    if (statusCol !== -1) {
      sheet.getRange(i + 2, statusCol + 1).setValue(
        totalPaid >= totalTarget && totalTarget > 0 ? "paid" : totalPaid > 0 ? "partial" : "unpaid"
      );
    }
    
    var paidDateCol = headers.indexOf("paidDate");
    if (paidDateCol !== -1) sheet.getRange(i + 2, paidDateCol + 1).setValue(payment.paidDate || "");
    
    var result = {};
    for (var h = 0; h < headers.length; h++) {
      if (String(headers[h]).match(/^p\d+_/)) continue;
      if (headers[h] === "payments") continue;
      result[headers[h]] = sheet.getRange(i + 2, h + 1).getValue();
    }
    result.payments = allPayments;
    result.amount = totalPaid;
    return result;
  }
  throw new Error("ডাটা পাওয়া যায়নি");
}

// ===== ইনভেস্টমেন্ট পেমেন্ট যোগ (কলাম-ভিত্তিক) =====
function handleAddInvestmentPayment(investmentId, payment) {
  var sheet = getSpreadsheet().getSheetByName("investments");
  if (!sheet) throw new Error("investments শিট পাওয়া যায়নি");
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error("ডাটা পাওয়া যায়নি");
  
  var data = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  var idCol = headers.indexOf("id");
  
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idCol]) !== String(investmentId)) continue;
    
    // Read existing column-based payments
    var existingPayments = readInvPaymentsFromColumns(data[i], headers);
    
    // Fallback: JSON payments → প্রথমে কলামে মাইগ্রেট করুন
    var paymentsCol = headers.indexOf("payments");
    if (existingPayments.length === 0 && paymentsCol !== -1 && data[i][paymentsCol]) {
      try {
        var parsed = JSON.parse(String(data[i][paymentsCol]));
        if (Array.isArray(parsed) && parsed.length > 0) {
          // JSON পেমেন্টগুলো কলামে লিখুন
          for (var jp = 0; jp < parsed.length; jp++) {
            writeInvPaymentToColumns(sheet, i + 2, headers, parsed[jp], jp + 1);
            headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
          }
          existingPayments = parsed;
          // JSON কলাম ক্লিয়ার
          sheet.getRange(i + 2, paymentsCol + 1).setValue("");
        }
      } catch(e) {}
    }
    
    // New payment
    var newPayment = {
      amount: Number(payment.amount) || 0,
      paidDate: payment.paidDate || new Date().toISOString().split("T")[0],
      receiptUrl: payment.receiptUrl || "",
      note: payment.note || "",
      type: payment.type || "installment"
    };
    
    // Write to next column
    var nextIndex = existingPayments.length + 1;
    writeInvPaymentToColumns(sheet, i + 2, headers, newPayment, nextIndex);
    
    // Clear old JSON payments column (safety)
    if (paymentsCol !== -1) {
      sheet.getRange(i + 2, paymentsCol + 1).setValue("");
    }
    
    // Re-read all payments
    headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var updatedRow = sheet.getRange(i + 2, 1, 1, sheet.getLastColumn()).getValues()[0];
    var allPayments = readInvPaymentsFromColumns(updatedRow, headers);
    
    // Calculate totals - সকল পেমেন্ট একত্রে (আদায়/ফেরত)
    var allTotal = allPayments.reduce(function(s, p) { return s + (Number(p.amount) || 0); }, 0);
    
    // Update totalPaid
    var totalPaidCol = headers.indexOf("totalPaid");
    if (totalPaidCol !== -1) sheet.getRange(i + 2, totalPaidCol + 1).setValue(allTotal);
    var returnAmountCol = headers.indexOf("returnAmount");
    if (returnAmountCol !== -1) sheet.getRange(i + 2, returnAmountCol + 1).setValue(0);
    
    // Build result
    var result = {};
    for (var h = 0; h < headers.length; h++) {
      if (String(headers[h]).match(/^ip\d+_/)) continue;
      if (headers[h] === "payments") continue;
      result[headers[h]] = updatedRow[h];
    }
    result.payments = allPayments;
    result.totalPaid = allTotal;
    result.returnAmount = 0;
    return result;
  }
  throw new Error("ইনভেস্টমেন্ট পাওয়া যায়নি");
}

function handleAddSpecialDueDefinition(definition) {
  var sheet = getOrCreateSheet("special_due_definitions", ["id", "title", "amount", "description", "createdAt"]);
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var newDef = {
    id: generateId(),
    title: definition.title || "",
    amount: Number(definition.amount) || 0,
    description: definition.description || "",
    createdAt: new Date().toISOString().split("T")[0]
  };
  var row = headers.map(function(h) { return newDef[h] !== undefined ? newDef[h] : ""; });
  sheet.appendRow(row);
  return newDef;
}

// ===== নোটিফিকেশন পাঠানো =====
function handleSendNotification(notification) {
  var sheet = getOrCreateSheet("notifications", ["id", "title", "message", "target", "createdBy", "createdByName", "createdAt", "readBy", "dismissedBy"]);
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var newNotification = {
    id: generateId(),
    title: notification.title || "",
    message: notification.message || "",
    target: notification.target || "all",
    createdBy: notification.createdBy || "",
    createdByName: notification.createdByName || "",
    createdAt: new Date().toISOString().split("T")[0],
    readBy: "",
    dismissedBy: ""
  };
  var row = headers.map(function(h) { return newNotification[h] !== undefined ? newNotification[h] : ""; });
  sheet.appendRow(row);
  return newNotification;
}

// ===== নোটিফিকেশন পঠিত হিসেবে চিহ্নিত =====
function handleMarkNotificationRead(notificationId, memberId) {
  var sheet = getSpreadsheet().getSheetByName("notifications");
  if (!sheet || sheet.getLastRow() <= 1) throw new Error("ডাটা পাওয়া যায়নি");
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var idCol = headers.indexOf("id");
  var readByCol = headers.indexOf("readBy");
  
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idCol]) === String(notificationId)) {
      var readBy = String(data[i][readByCol] || "");
      var readList = readBy.split(",").map(function(s) { return s.trim(); }).filter(Boolean);
      if (readList.indexOf(memberId) === -1) {
        readList.push(memberId);
        sheet.getRange(i + 2, readByCol + 1).setValue(readList.join(","));
      }
      return { success: true };
    }
  }
  throw new Error("নোটিফিকেশন পাওয়া যায়নি");
}

// ===== নোটিফিকেশন ব্যক্তিগতভাবে সরানো/ডিসমিস =====
function handleDismissNotification(notificationId, memberId) {
  var sheet = getSpreadsheet().getSheetByName("notifications");
  if (!sheet || sheet.getLastRow() <= 1) throw new Error("ডাটা পাওয়া যায়নি");
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var idCol = headers.indexOf("id");
  var dismissedByCol = headers.indexOf("dismissedBy");
  
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idCol]) === String(notificationId)) {
      var dismissedBy = String(data[i][dismissedByCol] || "");
      var dismissedList = dismissedBy.split(",").map(function(s) { return s.trim(); }).filter(Boolean);
      if (dismissedList.indexOf(memberId) === -1) {
        dismissedList.push(memberId);
        sheet.getRange(i + 2, dismissedByCol + 1).setValue(dismissedList.join(","));
      }
      return { success: true };
    }
  }
  throw new Error("নোটিফিকেশন পাওয়া যায়নি");
}

// ===== পেমেন্ট রেকর্ড - সমন্বিত পেমেন্ট হিস্ট্রি =====
function handleGetPaymentRecords(memberId) {
  var records = sheetToArray("payment_records");
  if (memberId) {
    records = records.filter(function(r) { return String(r.memberId) === String(memberId); });
  }
  // specialAmounts JSON পার্স
  records.forEach(function(r) {
    if (r.specialAmounts) {
      try { r.specialAmounts = JSON.parse(String(r.specialAmounts)); } catch(e) { r.specialAmounts = {}; }
    } else { r.specialAmounts = {}; }
  });
  // সর্বশেষ আগে
  records.sort(function(a, b) { return String(b.createdAt || "").localeCompare(String(a.createdAt || "")); });
  return records;
}

function handleAddPaymentRecord(record) {
  var sheet = getOrCreateSheet("payment_records", ["id", "memberId", "memberName", "monthFrom", "monthTo", "monthCount", "monthlyAmount", "perMonthAmount", "annualAmount", "specialAmounts", "grandTotal", "receiptNumber", "receiptUrl", "receiver", "paidDate", "createdAt"]);
  var id = generateId();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  var data = {
    id: id,
    memberId: record.memberId || "",
    memberName: record.memberName || "",
    monthFrom: record.monthFrom || "",
    monthTo: record.monthTo || "",
    monthCount: Number(record.monthCount) || 0,
    monthlyAmount: Number(record.monthlyAmount) || 0,
    perMonthAmount: Number(record.perMonthAmount) || 0,
    annualAmount: Number(record.annualAmount) || 0,
    specialAmounts: record.specialAmounts ? JSON.stringify(record.specialAmounts) : "{}",
    grandTotal: Number(record.grandTotal) || 0,
    receiptNumber: record.receiptNumber || "",
    receiptUrl: record.receiptUrl || "",
    receiver: record.receiver || "",
    paidDate: record.paidDate || new Date().toISOString().split("T")[0],
    createdAt: new Date().toISOString()
  };
  
  var row = headers.map(function(h) { return data[h] !== undefined ? data[h] : ""; });
  sheet.appendRow(row);
  
  // JSON পার্স করে রিটার্ন
  data.specialAmounts = record.specialAmounts || {};
  return data;
}

// ===== পেমেন্ট রিকোয়েস্ট =====
function handleGetPaymentRequests(memberId) {
  var all = sheetToArray("payment_requests");
  if (memberId) {
    return all.filter(function(r) { return String(r.memberId) === String(memberId); });
  }
  return all;
}

function handleAddPaymentRequest(request) {
  var sheet = getSpreadsheet().getSheetByName("payment_requests");
  var id = generateId();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  var data = {
    id: id,
    memberId: request.memberId || "",
    memberName: request.memberName || "",
    assignedAdmin: request.assignedAdmin || "",
    monthFrom: request.monthFrom || "",
    monthTo: request.monthTo || "",
    monthCount: Number(request.monthCount) || 0,
    monthlyAmount: Number(request.monthlyAmount) || 0,
    perMonthAmount: Number(request.perMonthAmount) || 0,
    annualAmount: Number(request.annualAmount) || 0,
    grandTotal: Number(request.grandTotal) || 0,
    paymentMethod: request.paymentMethod || "",
    paymentProofUrl: request.paymentProofUrl || "",
    status: "pending",
    adminNote: "",
    createdAt: new Date().toISOString(),
    reviewedAt: "",
    reviewedBy: ""
  };
  
  var row = headers.map(function(h) { return data[h] !== undefined ? data[h] : ""; });
  sheet.appendRow(row);
  return data;
}

function handleApprovePaymentRequest(id, updateData) {
  var updates = {
    status: "approved",
    reviewedAt: new Date().toISOString(),
    reviewedBy: updateData.reviewedBy || "",
    adminNote: updateData.adminNote || ""
  };
  if (updateData.monthlyAmount !== undefined) updates.monthlyAmount = Number(updateData.monthlyAmount);
  if (updateData.perMonthAmount !== undefined) updates.perMonthAmount = Number(updateData.perMonthAmount);
  if (updateData.annualAmount !== undefined) updates.annualAmount = Number(updateData.annualAmount);
  if (updateData.grandTotal !== undefined) updates.grandTotal = Number(updateData.grandTotal);
  
  return handleUpdateRow("payment_requests", id, updates);
}

function handleRejectPaymentRequest(id, updateData) {
  var updates = {
    status: "rejected",
    reviewedAt: new Date().toISOString(),
    reviewedBy: updateData.reviewedBy || "",
    adminNote: updateData.adminNote || ""
  };
  
  return handleUpdateRow("payment_requests", id, updates);
}

function handleDeletePaymentRecord(id) {
  return handleDeleteRow("payment_records", id);
}

// ===== REVERSE PAYMENT ACTIONS =====

function handleReverseMonthlyDues(memberId, months) {
  if (!memberId || !months || !Array.isArray(months)) return { success: false, reversed: 0 };
  
  var sheet = getSpreadsheet().getSheetByName("monthly_dues");
  if (!sheet) return { success: true, reversed: 0 };
  
  var reversed = 0;
  var data = sheet.getDataRange().getValues();
  
  // কলাম-ভিত্তিক স্ট্রাকচার: প্রতি সদস্যের জন্য ROWS_PER_MEMBER সংখ্যক রো
  // memberId প্রথম রো-তে, month তৃতীয় রো-তে
  var col = 1; // কলাম ১ থেকে শুরু (0-indexed)
  while (col < (data[0] ? data[0].length : 0)) {
    // খুঁজে দেখো এই কলামটি কি এই সদস্যের
    var colMemberId = "";
    for (var r = 0; r < data.length; r++) {
      if (data[r] && data[r][0] === "memberId") {
        colMemberId = String(data[r][col] || "");
        break;
      }
    }
    
    if (colMemberId === memberId) {
      // এই কলামের মাস ও স্ট্যাটাস রো খুঁজো
      for (var r = 0; r < data.length; r++) {
        if (data[r] && data[r][0] === "month") {
          var monthVal = String(data[r][col] || "");
          if (months.indexOf(monthVal) !== -1) {
            // এই মাসের পেমেন্ট unpaid করো
            for (var r2 = 0; r2 < data.length; r2++) {
              if (data[r2][0] === "status") sheet.getRange(r2 + 1, col + 1).setValue("unpaid");
              if (data[r2][0] === "amount") sheet.getRange(r2 + 1, col + 1).setValue(0);
              if (data[r2][0] === "paidDate") sheet.getRange(r2 + 1, col + 1).setValue("");
              if (data[r2][0] === "receiver") sheet.getRange(r2 + 1, col + 1).setValue("");
              if (data[r2][0] === "receiptUrl") sheet.getRange(r2 + 1, col + 1).setValue("");
            }
            reversed++;
          }
        }
      }
    }
    col++;
  }
  
  // ফলব্যাক: যদি row-based স্ট্রাকচার হয় (হেডারসহ টেবিল)
  if (reversed === 0) {
    var headers = data[0] || [];
    var memberIdIdx = headers.indexOf("memberId");
    var monthIdx = headers.indexOf("month");
    var statusIdx = headers.indexOf("status");
    var amountIdx = headers.indexOf("amount");
    var paidDateIdx = headers.indexOf("paidDate");
    var receiverIdx = headers.indexOf("receiver");
    var receiptUrlIdx = headers.indexOf("receiptUrl");
    
    if (memberIdIdx !== -1 && monthIdx !== -1) {
      for (var r = data.length - 1; r >= 1; r--) {
        if (String(data[r][memberIdIdx]) === memberId && months.indexOf(String(data[r][monthIdx])) !== -1) {
          // ডিলিট বা unpaid করো
          if (statusIdx !== -1) sheet.getRange(r + 1, statusIdx + 1).setValue("unpaid");
          if (amountIdx !== -1) sheet.getRange(r + 1, amountIdx + 1).setValue(0);
          if (paidDateIdx !== -1) sheet.getRange(r + 1, paidDateIdx + 1).setValue("");
          if (receiverIdx !== -1) sheet.getRange(r + 1, receiverIdx + 1).setValue("");
          if (receiptUrlIdx !== -1) sheet.getRange(r + 1, receiptUrlIdx + 1).setValue("");
          reversed++;
        }
      }
    }
  }
  
  return { success: true, reversed: reversed };
}

function handleReverseAnnualDuePayment(memberId, amount, receiptNumber) {
  if (!memberId) return { success: false };
  
  var sheet = getSpreadsheet().getSheetByName("annual_dues");
  if (!sheet) return { success: true };
  
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var idIdx = headers.indexOf("id");
  var memberIdIdx = headers.indexOf("memberId");
  var amountIdx = headers.indexOf("amount");
  var totalAmountIdx = headers.indexOf("totalAmount");
  var statusIdx = headers.indexOf("status");
  
  // পেমেন্ট কলাম (p1_amount, p2_amount...) খুঁজো
  for (var r = 1; r < data.length; r++) {
    if (String(data[r][memberIdIdx]) !== memberId) continue;
    
    // পেমেন্ট কলামগুলো থেকে ম্যাচিং পেমেন্ট খুঁজো ও মুছো
    var found = false;
    for (var c = 0; c < headers.length; c++) {
      var h = String(headers[c]);
      if (h.match(/^p\d+_amount$/) && parseFloat(data[r][c] || 0) === parseFloat(amount)) {
        // রিসিপ্ট নম্বর চেক (যদি দেওয়া থাকে)
        var pNum = h.replace("_amount", "");
        var rnIdx = headers.indexOf(pNum + "_receiptNumber");
        if (receiptNumber && rnIdx !== -1 && String(data[r][rnIdx]) !== receiptNumber) continue;
        
        // এই পেমেন্ট কলামগুলো ক্লিয়ার করো
        sheet.getRange(r + 1, c + 1).setValue("");
        if (rnIdx !== -1) sheet.getRange(r + 1, rnIdx + 1).setValue("");
        var pdIdx = headers.indexOf(pNum + "_paidDate");
        if (pdIdx !== -1) sheet.getRange(r + 1, pdIdx + 1).setValue("");
        var rcvIdx = headers.indexOf(pNum + "_receiver");
        if (rcvIdx !== -1) sheet.getRange(r + 1, rcvIdx + 1).setValue("");
        var ruIdx = headers.indexOf(pNum + "_receiptUrl");
        if (ruIdx !== -1) sheet.getRange(r + 1, ruIdx + 1).setValue("");
        
        found = true;
        break;
      }
    }
    
    if (found) {
      // মোট paid রিক্যালকুলেট করো
      var totalPaid = 0;
      var updatedData = sheet.getRange(r + 1, 1, 1, headers.length).getValues()[0];
      for (var c = 0; c < headers.length; c++) {
        if (String(headers[c]).match(/^p\d+_amount$/)) {
          totalPaid += parseFloat(updatedData[c] || 0);
        }
      }
      if (amountIdx !== -1) sheet.getRange(r + 1, amountIdx + 1).setValue(totalPaid);
      var ta = parseFloat(data[r][totalAmountIdx] || 0);
      var newStatus = totalPaid <= 0 ? "unpaid" : (totalPaid >= ta ? "paid" : "partial");
      if (statusIdx !== -1) sheet.getRange(r + 1, statusIdx + 1).setValue(newStatus);
      break;
    }
  }
  
  return { success: true };
}

function handleReverseSpecialDuePayment(memberId, title, amount, receiptNumber) {
  if (!memberId || !title) return { success: false };
  
  var sheet = getSpreadsheet().getSheetByName("special_dues");
  if (!sheet) return { success: true };
  
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var memberIdIdx = headers.indexOf("memberId");
  var titleIdx = headers.indexOf("title");
  var amountIdx = headers.indexOf("amount");
  var totalAmountIdx = headers.indexOf("totalAmount");
  var statusIdx = headers.indexOf("status");
  
  for (var r = 1; r < data.length; r++) {
    if (String(data[r][memberIdIdx]) !== memberId || String(data[r][titleIdx]) !== title) continue;
    
    var found = false;
    for (var c = 0; c < headers.length; c++) {
      var h = String(headers[c]);
      if (h.match(/^p\d+_amount$/) && parseFloat(data[r][c] || 0) === parseFloat(amount)) {
        var pNum = h.replace("_amount", "");
        var rnIdx = headers.indexOf(pNum + "_receiptNumber");
        if (receiptNumber && rnIdx !== -1 && String(data[r][rnIdx]) !== receiptNumber) continue;
        
        sheet.getRange(r + 1, c + 1).setValue("");
        if (rnIdx !== -1) sheet.getRange(r + 1, rnIdx + 1).setValue("");
        var pdIdx = headers.indexOf(pNum + "_paidDate");
        if (pdIdx !== -1) sheet.getRange(r + 1, pdIdx + 1).setValue("");
        var rcvIdx = headers.indexOf(pNum + "_receiver");
        if (rcvIdx !== -1) sheet.getRange(r + 1, rcvIdx + 1).setValue("");
        var ruIdx = headers.indexOf(pNum + "_receiptUrl");
        if (ruIdx !== -1) sheet.getRange(r + 1, ruIdx + 1).setValue("");
        
        found = true;
        break;
      }
    }
    
    if (found) {
      var totalPaid = 0;
      var updatedData = sheet.getRange(r + 1, 1, 1, headers.length).getValues()[0];
      for (var c = 0; c < headers.length; c++) {
        if (String(headers[c]).match(/^p\d+_amount$/)) {
          totalPaid += parseFloat(updatedData[c] || 0);
        }
      }
      if (amountIdx !== -1) sheet.getRange(r + 1, amountIdx + 1).setValue(totalPaid);
      var ta = parseFloat(data[r][totalAmountIdx] || 0);
      var newStatus = totalPaid <= 0 ? "unpaid" : (totalPaid >= ta ? "paid" : "partial");
      if (statusIdx !== -1) sheet.getRange(r + 1, statusIdx + 1).setValue(newStatus);
      break;
    }
  }
  
  return { success: true };
}

// ===== এসএমএস সেটিংস =====
function handleGetSmsSettings() {
  var sheet = getOrCreateSheet("sms_settings", ["key", "value"]);
  var data = [];
  if (sheet.getLastRow() > 1) {
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    rows.forEach(function(row) { data.push({ key: row[0], value: row[1] }); });
  }
  var config = {};
  data.forEach(function(row) {
    if (row.key === "rules") {
      try { config[row.key] = JSON.parse(row.value); } catch(e) { config[row.key] = []; }
    } else if (row.key === "enabled") {
      config[row.key] = row.value === "true" || row.value === true;
    } else {
      config[row.key] = row.value;
    }
  });
  return config;
}

function handleSaveSmsSettings(config) {
  var sheet = getOrCreateSheet("sms_settings", ["key", "value"]);
  // সব ক্লিয়ার করে নতুন করে লিখব
  if (sheet.getLastRow() > 1) {
    sheet.deleteRows(2, sheet.getLastRow() - 1);
  }
  var entries = [
    ["apiUrl", config.apiUrl || ""],
    ["apiKey", config.apiKey || ""],
    ["senderId", config.senderId || ""],
    ["enabled", config.enabled ? "true" : "false"],
    ["rules", JSON.stringify(config.rules || [])],
  ];
  entries.forEach(function(entry) {
    sheet.appendRow(entry);
  });
  return { success: true };
}

function handleSendTestSms(phone) {
  var smsConfig = handleGetSmsSettings();
  if (!smsConfig.apiUrl || !smsConfig.apiKey) {
    throw new Error("এসএমএস API URL ও API Key পূরণ করা হয়নি");
  }
  var settings = handleGetSettings();
  var orgName = settings.orgName || "সমিতি";
  var message = "টেস্ট এসএমএস: " + orgName + " থেকে পাঠানো হয়েছে। আপনার SMS সিস্টেম সঠিকভাবে কাজ করছে।";
  return sendSmsViaGateway(smsConfig, phone, message);
}

// সব BD SMS গেটওয়ে সাপোর্ট করে এমন ইউনিভার্সাল SMS সেন্ডার
function sendSmsViaGateway(smsConfig, phone, message) {
  try {
    var url = smsConfig.apiUrl;
    var apiKey = smsConfig.apiKey;
    var senderId = smsConfig.senderId;
    
    if (!url || !apiKey) {
      throw new Error("API URL বা API Key খালি আছে");
    }
    
    // URL থেকে গেটওয়ে ডিটেক্ট
    var urlLower = url.toLowerCase();
    var payload, options, response, result, responseCode;
    
    // --- smsinbd গেটওয়ে (api_token, contact_number, senderid, message) ---
    if (urlLower.indexOf("smsinbd") !== -1) {
      var formattedPhone = String(phone).replace(/[^0-9]/g, "");
      if (formattedPhone.indexOf("88") !== 0) {
        formattedPhone = "88" + formattedPhone;
      }
      
      var getUrl = url + 
        "?api_token=" + encodeURIComponent(String(apiKey).trim()) + 
        "&senderid=" + encodeURIComponent(String(senderId).trim()) + 
        "&message=" + encodeURIComponent(message) + 
        "&contact_number=" + encodeURIComponent(formattedPhone);
      
      Logger.log("smsinbd URL: " + getUrl);
      
      options = { method: "get", muteHttpExceptions: true };
      response = UrlFetchApp.fetch(getUrl, options);
      responseCode = response.getResponseCode();
      result = response.getContentText();
      Logger.log("smsinbd Response: " + responseCode + " - " + result);
      try { result = JSON.parse(result); } catch(e) {}
      
      if (result && result.errormsg) {
        throw new Error("Gateway error: " + result.errormsg);
      }
      if (responseCode < 200 || responseCode >= 300) {
        throw new Error("Gateway HTTP " + responseCode + ": " + JSON.stringify(result));
      }
      return { success: true, response: result, httpCode: responseCode };
    }
    
    // --- bulksmsbd গেটওয়ে (api_key, number, senderid, message) ---
    if (urlLower.indexOf("bulksmsbd") !== -1) {
      var formattedPhone = String(phone).replace(/[^0-9]/g, "");
      if (formattedPhone.indexOf("88") !== 0) {
        formattedPhone = "88" + formattedPhone;
      }
      var getUrl = url + 
        "?api_key=" + encodeURIComponent(String(apiKey).trim()) + 
        "&number=" + encodeURIComponent(formattedPhone) + 
        "&message=" + encodeURIComponent(message) + "&type=text";
      if (senderId && String(senderId).trim() !== "") {
        getUrl += "&senderid=" + encodeURIComponent(String(senderId).trim());
      }
      options = { method: "get", muteHttpExceptions: true };
      response = UrlFetchApp.fetch(getUrl, options);
      responseCode = response.getResponseCode();
      result = response.getContentText();
      try { result = JSON.parse(result); } catch(e) {}
      if (responseCode < 200 || responseCode >= 300) {
        throw new Error("Gateway HTTP " + responseCode + ": " + JSON.stringify(result));
      }
      return { success: true, response: result, httpCode: responseCode };
    }
    
    if (urlLower.indexOf("sms.net.bd") !== -1 || urlLower.indexOf("alphanet") !== -1) {
      var getUrl = url + 
        "?api_key=" + encodeURIComponent(apiKey) + 
        "&msg=" + encodeURIComponent(message) + 
        "&to=" + encodeURIComponent(phone);
      options = { method: "get", muteHttpExceptions: true };
      response = UrlFetchApp.fetch(getUrl, options);
      responseCode = response.getResponseCode();
      result = response.getContentText();
      try { result = JSON.parse(result); } catch(e) {}
      if (responseCode < 200 || responseCode >= 300) {
        throw new Error("Gateway HTTP " + responseCode + ": " + JSON.stringify(result));
      }
      if (result && result.error) {
        throw new Error("Gateway error: " + JSON.stringify(result));
      }
      return { success: true, response: result, httpCode: responseCode };
    }
    
    if (urlLower.indexOf("greenweb") !== -1) {
      payload = {
        to: phone,
        message: message,
        token: apiKey
      };
      options = {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      };
      response = UrlFetchApp.fetch(url, options);
      responseCode = response.getResponseCode();
      result = response.getContentText();
      try { result = JSON.parse(result); } catch(e) {}
      if (responseCode < 200 || responseCode >= 300) {
        throw new Error("Gateway HTTP " + responseCode + ": " + JSON.stringify(result));
      }
      return { success: true, response: result, httpCode: responseCode };
    }
    
    if (urlLower.indexOf("elitbuzz") !== -1) {
      var getUrl = url + 
        "?api_key=" + encodeURIComponent(apiKey) + 
        "&sender_id=" + encodeURIComponent(senderId) + 
        "&contacts=" + encodeURIComponent(phone) + 
        "&msg=" + encodeURIComponent(message) +
        "&type=text";
      options = { method: "get", muteHttpExceptions: true };
      response = UrlFetchApp.fetch(getUrl, options);
      responseCode = response.getResponseCode();
      result = response.getContentText();
      try { result = JSON.parse(result); } catch(e) {}
      if (responseCode < 200 || responseCode >= 300) {
        throw new Error("Gateway HTTP " + responseCode + ": " + JSON.stringify(result));
      }
      return { success: true, response: result, httpCode: responseCode };
    }
    
    // --- ডিফল্ট: POST JSON (অন্যান্য গেটওয়ে) ---
    payload = {
      api_key: apiKey,
      apikey: apiKey,
      senderid: senderId,
      sender_id: senderId,
      number: phone,
      contacts: phone,
      to: phone,
      message: message,
      msg: message,
      type: "text"
    };
    options = {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    };
    response = UrlFetchApp.fetch(url, options);
    responseCode = response.getResponseCode();
    result = response.getContentText();
    try { result = JSON.parse(result); } catch(e) {}
    if (responseCode < 200 || responseCode >= 300) {
      throw new Error("Gateway HTTP " + responseCode + ": " + JSON.stringify(result));
    }
    return { success: true, response: result, httpCode: responseCode };
  } catch (err) {
    Logger.log("SMS Error: " + err.message);
    throw new Error("এসএমএস পাঠাতে ব্যর্থ: " + err.message);
  }
}

// ===== উত্তোলন (Withdrawals) =====
function handleGetWithdrawals(memberId) {
  var all = sheetToArray("withdrawals");
  if (!memberId) return all;
  return all.filter(function(w) { return String(w.memberId) === String(memberId); });
}

function handleAddWithdrawal(withdrawal) {
  var sheet = getOrCreateSheet("withdrawals", ["id", "memberId", "amount", "totalDeposited", "adminId", "adminName", "applicationUrl", "note", "date", "createdAt"]);
  var id = generateId();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = {
    id: id,
    memberId: withdrawal.memberId || "",
    amount: Number(withdrawal.amount) || 0,
    totalDeposited: Number(withdrawal.totalDeposited) || 0,
    adminId: withdrawal.adminId || "",
    adminName: withdrawal.adminName || "",
    applicationUrl: withdrawal.applicationUrl || "",
    note: withdrawal.note || "",
    date: withdrawal.date || new Date().toISOString().split("T")[0],
    createdAt: new Date().toISOString()
  };
  var row = headers.map(function(h) { return data[h] !== undefined ? data[h] : ""; });
  sheet.appendRow(row);
  return data;
}

// ===== সার্ভার → Sheets সিঙ্ক ফাংশনসমূহ =====

// শিট হেডার ম্যাপ — syncReplaceSheet এ শিট না থাকলে অটো-তৈরি করতে ব্যবহৃত
var SHEET_HEADERS_MAP = {
  "members": ["id", "memberId", "name", "phone", "email", "photo", "nidCard", "dateOfBirth", "group", "assignedAdmin", "designation", "status", "joinDate", "address", "profession", "nomineeName", "nomineePhone", "nomineeRelation", "nomineeNid"],
  "groups_table": ["id", "name", "adminName", "adminPhone", "adminPassword", "monthlyRates", "role"],
  "monthly_dues": [],
  "annual_dues": ["id", "memberId", "year", "totalAmount", "amount", "status", "paidDate", "receiver", "receiptUrl", "payments"],
  "special_dues": ["id", "memberId", "title", "totalAmount", "amount", "status", "paidDate", "receiver", "receiptUrl", "payments"],
  "special_due_definitions": ["id", "title", "amount", "description", "createdAt"],
  "expenses": ["id", "description", "amount", "date", "category", "approvedBy"],
  "investments": ["id", "description", "amount", "date", "type", "status", "recipientName", "recipientPhone", "recipientAddress", "recipientNidUrl", "agreementUrl", "totalInstallments", "installmentAmount", "returnAmount", "returnDate", "profitAmount", "lossAmount", "totalPaid", "payments", "approvedBy", "adminId"],
  "notifications": ["id", "title", "message", "target", "createdBy", "createdByName", "createdAt", "readBy", "dismissedBy"],
  "payment_records": ["id", "memberId", "memberName", "monthFrom", "monthTo", "monthCount", "monthlyAmount", "perMonthAmount", "annualAmount", "specialAmounts", "grandTotal", "receiptNumber", "receiptUrl", "receiver", "paidDate", "createdAt"],
  "payment_requests": ["id", "memberId", "memberName", "memberPhone", "amount", "months", "paymentMethod", "transactionId", "screenshotUrl", "status", "adminNote", "receiptNumber", "receiptUrl", "approvedBy", "createdAt", "updatedAt"],
  "bank_transactions": ["id", "type", "amount", "date", "description", "receiptUrl", "bankName", "accountInfo", "recordedBy", "adminId", "status", "createdAt"],
  "withdrawals": ["id", "memberId", "amount", "totalDeposited", "adminId", "adminName", "applicationUrl", "note", "date", "createdAt"]
};

// হেল্পার: শিট ক্লিয়ার করে নতুন ডাটা লেখে (হেডার রেখে)
// শিট না থাকলে অটো-তৈরি করে
function syncReplaceSheet(sheetName, rows, fieldMap) {
  if (!rows || !Array.isArray(rows) || rows.length === 0) return { synced: 0 };
  
  // শিট না থাকলে অটো-তৈরি (getOrCreateSheet ব্যবহার)
  var defaultHeaders = SHEET_HEADERS_MAP[sheetName] || [];
  var sheet;
  if (defaultHeaders.length > 0) {
    sheet = getOrCreateSheet(sheetName, defaultHeaders);
  } else {
    sheet = getSpreadsheet().getSheetByName(sheetName);
  }
  if (!sheet) return { synced: 0, error: sheetName + " শিট পাওয়া যায়নি" };
  
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) lastCol = 1;
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  
  // হেডার খালি হলে ডাটার key থেকে হেডার তৈরি
  if (!headers || headers.length === 0 || (headers.length === 1 && !headers[0])) {
    var sampleRow = fieldMap ? fieldMap(rows[0]) : rows[0];
    headers = Object.keys(sampleRow);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }
  
  // পুরনো ডাটা মুছে ফেলো (হেডার রেখে)
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).clear();
  }
  
  // নতুন ডাটা লেখো
  var writeData = [];
  for (var i = 0; i < rows.length; i++) {
    var r = fieldMap ? fieldMap(rows[i]) : rows[i];
    var rowArr = [];
    for (var h = 0; h < headers.length; h++) {
      var key = headers[h];
      var val = r[key];
      rowArr.push(val !== undefined && val !== null ? val : "");
    }
    writeData.push(rowArr);
  }
  
  if (writeData.length > 0) {
    sheet.getRange(2, 1, writeData.length, headers.length).setValues(writeData);
  }
  
  return { synced: writeData.length };
}

// 1. Members সিঙ্ক
function handleSyncMembers(members) {
  if (!members || members.length === 0) return { synced: 0 };
  return syncReplaceSheet("members", members, function(m) {
    // nominee অবজেক্ট → ফ্ল্যাট ফিল্ড
    var nominee = m.nominee || {};
    return {
      id: m.id || "",
      memberId: m.memberId || "",
      name: m.name || "",
      phone: m.phone || "",
      email: m.email || "",
      photo: m.photo || "",
      nidCard: m.nidCard || "",
      dateOfBirth: m.dateOfBirth || "",
      group: m.group || "",
      assignedAdmin: m.assignedAdmin || "",
      designation: m.designation || "",
      nomineeName: nominee.name || m.nomineeName || "",
      nomineePhone: nominee.phone || m.nomineePhone || "",
      nomineeNid: nominee.nidCard || m.nomineeNid || "",
      nomineeNidUrl: m.nomineeNidUrl || "",
      nomineeRelationship: nominee.relationship || m.nomineeRelationship || "",
      username: m.username || "",
      password: m.password || "",
      role: m.role || "member",
      avatar: m.avatar || "",
      joinDate: m.joinDate || "",
      active: m.active === true || m.active === "true" || m.active === 1 ? true : false,
      agreementPaper: m.agreementPaper || "",
      memberGroup: m.memberGroup || "",
      shares: Number(m.shares) || 1,
      addFee: Number(m.addFee) || 0,
      addFeeReceipt: m.addFeeReceipt || "",
      memberStatus: m.memberStatus || "active"
    };
  });
}

// 2. Groups সিঙ্ক
function handleSyncGroups(groups) {
  if (!groups || groups.length === 0) return { synced: 0 };
  return syncReplaceSheet("groups", groups, function(g) {
    var rates = g.monthlyRates;
    if (rates && typeof rates !== "string") {
      try { rates = JSON.stringify(rates); } catch(e) { rates = "[]"; }
    }
    return {
      id: g.id || "",
      name: g.name || "",
      startDate: g.startDate || "",
      description: g.description || "",
      annualDueAmount: Number(g.annualDueAmount) || 0,
      monthlyRates: rates || "[]",
      createdAt: g.createdAt || ""
    };
  });
}

// 3. Monthly Dues সিঙ্ক (কলাম-ভিত্তিক ফরম্যাটে)
function handleSyncMonthlyDues(dues) {
  if (!dues || dues.length === 0) return { synced: 0 };
  
  var sheet = getSpreadsheet().getSheetByName("monthly_dues");
  if (!sheet) return { synced: 0 };
  
  // প্রথমে সদস্য ভিত্তিক গ্রুপ করি
  var byMember = {};
  for (var i = 0; i < dues.length; i++) {
    var d = dues[i];
    var mid = d.memberId || "";
    if (!byMember[mid]) byMember[mid] = [];
    byMember[mid].push(d);
  }
  
  // শিট ক্লিয়ার
  sheet.clear();
  
  // কলাম-ভিত্তিক ফরম্যাটে লেখা
  var currentRow = 1;
  var memberIds = Object.keys(byMember);
  
  for (var m = 0; m < memberIds.length; m++) {
    var memberId = memberIds[m];
    var memberDues = byMember[memberId];
    
    // সর্ট by month
    memberDues.sort(function(a, b) {
      return monthLabelToNumeric(a.month) - monthLabelToNumeric(b.month);
    });
    
    // Row 1: memberId header
    sheet.getRange(currentRow, 1).setValue("memberId");
    sheet.getRange(currentRow, 2).setValue(memberId);
    
    // Rows 2-8: ফিল্ড + মাসের ডাটা
    var fields = ["id", "month", "amount", "status", "paidDate", "receiver", "receiptUrl"];
    for (var f = 0; f < fields.length; f++) {
      sheet.getRange(currentRow + 1 + f, 1).setValue(fields[f]);
      for (var d2 = 0; d2 < memberDues.length; d2++) {
        sheet.getRange(currentRow + 1 + f, 2 + d2).setValue(
          memberDues[d2][fields[f]] !== undefined ? memberDues[d2][fields[f]] : ""
        );
      }
    }
    
    currentRow += ROWS_PER_MEMBER;
  }
  
  return { synced: dues.length };
}

// 4. Annual Dues সিঙ্ক (পেমেন্ট কলামসহ)
function handleSyncAnnualDues(dues) {
  if (!dues || dues.length === 0) return { synced: 0 };
  var sheet = getSpreadsheet().getSheetByName("annual_dues");
  if (!sheet) return { synced: 0 };
  
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  // ক্লিয়ার
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).clear();
  }
  
  for (var i = 0; i < dues.length; i++) {
    var d = dues[i];
    var rowData = headers.map(function(h) {
      if (h === "payments") return "";
      if (String(h).match(/^p\d+_/)) return "";
      return d[h] !== undefined && d[h] !== null ? d[h] : "";
    });
    sheet.appendRow(rowData);
    
    // পেমেন্ট কলামে লেখা
    var payments = d.payments || [];
    if (typeof payments === "string") {
      try { payments = JSON.parse(payments); } catch(e) { payments = []; }
    }
    headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    for (var p = 0; p < payments.length; p++) {
      writePaymentToColumns(sheet, i + 2, headers, payments[p], p + 1);
      headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    }
  }
  
  return { synced: dues.length };
}

// 5. Special Dues সিঙ্ক
function handleSyncSpecialDues(dues) {
  if (!dues || dues.length === 0) return { synced: 0 };
  var sheet = getSpreadsheet().getSheetByName("special_dues");
  if (!sheet) return { synced: 0 };
  
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).clear();
  }
  
  for (var i = 0; i < dues.length; i++) {
    var d = dues[i];
    var rowData = headers.map(function(h) {
      if (h === "payments") return "";
      if (String(h).match(/^p\d+_/)) return "";
      return d[h] !== undefined && d[h] !== null ? d[h] : "";
    });
    sheet.appendRow(rowData);
    
    var payments = d.payments || [];
    if (typeof payments === "string") {
      try { payments = JSON.parse(payments); } catch(e) { payments = []; }
    }
    headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    for (var p = 0; p < payments.length; p++) {
      writePaymentToColumns(sheet, i + 2, headers, payments[p], p + 1);
      headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    }
  }
  
  return { synced: dues.length };
}

// 6. Expenses সিঙ্ক
function handleSyncExpenses(expenses) {
  return syncReplaceSheet("expenses", expenses);
}

// 7. Investments সিঙ্ক (পেমেন্ট কলামসহ)
function handleSyncInvestments(investments) {
  if (!investments || investments.length === 0) return { synced: 0 };
  var sheet = getSpreadsheet().getSheetByName("investments");
  if (!sheet) return { synced: 0 };
  
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).clear();
  }
  
  for (var i = 0; i < investments.length; i++) {
    var inv = investments[i];
    var rowData = headers.map(function(h) {
      if (h === "payments") return "";
      if (String(h).match(/^ip\d+_/)) return "";
      return inv[h] !== undefined && inv[h] !== null ? inv[h] : "";
    });
    sheet.appendRow(rowData);
    
    var payments = inv.payments || [];
    if (typeof payments === "string") {
      try { payments = JSON.parse(payments); } catch(e) { payments = []; }
    }
    headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    for (var p = 0; p < payments.length; p++) {
      writeInvPaymentToColumns(sheet, i + 2, headers, payments[p], p + 1);
      headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    }
  }
  
  return { synced: investments.length };
}

// 8. Payment Records সিঙ্ক
function handleSyncPaymentRecords(records) {
  if (!records || records.length === 0) return { synced: 0 };
  return syncReplaceSheet("payment_records", records, function(r) {
    // specialAmounts অবজেক্ট → JSON string
    if (r.specialAmounts && typeof r.specialAmounts !== "string") {
      try { r.specialAmounts = JSON.stringify(r.specialAmounts); } catch(e) { r.specialAmounts = "{}"; }
    }
    return r;
  });
}

// 8.1 Payment Requests সিঙ্ক
function handleSyncPaymentRequests(requests) {
  if (!requests || requests.length === 0) return { synced: 0 };
  return syncReplaceSheet("payment_requests", requests);
}

// 9. Notifications সিঙ্ক
function handleSyncNotifications(notifications) {
  return syncReplaceSheet("notifications", notifications);
}

// 10. Withdrawals সিঙ্ক
function handleSyncWithdrawals(withdrawals) {
  return syncReplaceSheet("withdrawals", withdrawals);
}

// 11. Special Due Definitions সিঙ্ক
function handleSyncSpecialDueDefinitions(definitions) {
  return syncReplaceSheet("special_due_definitions", definitions);
}

// 12. Bank Transactions সিঙ্ক
function handleSyncBankTransactions(transactions) {
  return syncReplaceSheet("bank_transactions", transactions);
}

// ===== ব্যানার CRUD =====
function handleGetBanners() {
  var banners = sheetToArray("banners");
  banners.forEach(function(b) {
    b.order = Number(b.order) || 0;
    b.active = b.active === true || b.active === "true" || b.active === 1 || b.active === "1";
  });
  banners.sort(function(a, b) { return a.order - b.order; });
  return banners;
}

function handleAddBanner(banner) {
  var sheet = getSpreadsheet().getSheetByName("banners");
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var id = generateId();
  var row = headers.map(function(h) {
    if (h === "id") return id;
    if (h === "createdAt") return new Date().toISOString();
    if (h === "active") return banner.active !== undefined ? banner.active : true;
    return banner[h] !== undefined ? banner[h] : "";
  });
  sheet.appendRow(row);
  banner.id = id;
  return banner;
}

function handleUpdateBanner(id, updates) {
  var sheet = getSpreadsheet().getSheetByName("banners");
  if (!sheet || sheet.getLastRow() <= 1) return { success: false };
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var idCol = headers.indexOf("id");
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idCol]) === String(id)) {
      for (var key in updates) {
        var col = headers.indexOf(key);
        if (col !== -1) {
          sheet.getRange(i + 2, col + 1).setValue(updates[key]);
        }
      }
      return { success: true };
    }
  }
  return { success: false };
}

// 13. Banners সিঙ্ক
function handleSyncBanners(banners) {
  return syncReplaceSheet("banners", banners);
}

// ===== Push Subscriptions =====
function handleSubscribePush(data) {
  var sheet = getOrCreateSheet("push_subscriptions", ["id", "samiti_code", "member_id", "endpoint", "p256dh", "auth", "created_at"]);
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues() : [];
  
  var samitiIdx = headers.indexOf("samiti_code");
  var memberIdx = headers.indexOf("member_id");
  var endpointIdx = headers.indexOf("endpoint");
  
  // Upsert: check existing
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][samitiIdx] === data.samiti_code && rows[i][memberIdx] === data.member_id && rows[i][endpointIdx] === data.endpoint) {
      // Update p256dh and auth
      var p256dhIdx = headers.indexOf("p256dh");
      var authIdx = headers.indexOf("auth");
      sheet.getRange(i + 2, p256dhIdx + 1).setValue(data.p256dh);
      sheet.getRange(i + 2, authIdx + 1).setValue(data.auth);
      return { success: true };
    }
  }
  
  // Insert new
  var id = Utilities.getUuid();
  var newRow = headers.map(function(h) {
    if (h === "id") return id;
    if (h === "created_at") return new Date().toISOString();
    return data[h] || "";
  });
  sheet.appendRow(newRow);
  return { success: true };
}

function handleUnsubscribePush(data) {
  var sheet = getSpreadsheet().getSheetByName("push_subscriptions");
  if (!sheet || sheet.getLastRow() <= 1) return { success: true };
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  var samitiIdx = headers.indexOf("samiti_code");
  var memberIdx = headers.indexOf("member_id");
  
  var toDelete = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    if (rows[i][samitiIdx] === data.samiti_code && rows[i][memberIdx] === data.member_id) {
      toDelete.push(i + 2);
    }
  }
  for (var j = 0; j < toDelete.length; j++) {
    sheet.deleteRow(toDelete[j]);
  }
  return { success: true };
}

function handleGetPushSubscriptions(data) {
  var sheet = getSpreadsheet().getSheetByName("push_subscriptions");
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  var samitiIdx = headers.indexOf("samiti_code");
  var memberIdx = headers.indexOf("member_id");
  var targetIds = data.target_member_ids || [];
  
  var result = [];
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][samitiIdx] !== data.samiti_code) continue;
    if (targetIds.length > 0 && targetIds.indexOf(rows[i][memberIdx]) === -1) continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = rows[i][j];
    }
    result.push(obj);
  }
  return result;
}

function handleSendPushNotifications(data) {
  // Google Apps Script থেকে সরাসরি Web Push পাঠানো সম্ভব নয় (VAPID signing নেই)
  // তাই এখানে শুধু সাবস্ক্রিপশন লিস্ট রিটার্ন করা হবে,
  // আসল পুশ পাঠানো MySQL PHP ব্যাকএন্ড থেকে হবে
  var subs = handleGetPushSubscriptions(data);
  return { sent: 0, failed: 0, subscriptions: subs.length, message: "Google Sheets ব্যাকএন্ড থেকে সরাসরি পুশ পাঠানো সম্ভব নয়। MySQL ব্যাকএন্ড ব্যবহার করুন।" };
}

// ===== মাইগ্রেশন ফাংশন =====
// এই ফাংশনটি ম্যানুয়ালি রান করুন নতুন ডিপ্লয়মেন্টের পর
function migrate() {
  initSheets();
  Logger.log("✅ মাইগ্রেশন সম্পন্ন হয়েছে!");
  return "মাইগ্রেশন সম্পন্ন!";
}
