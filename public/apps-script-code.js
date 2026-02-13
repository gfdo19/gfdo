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
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }
  return sheet;
}

// শিট ইনিশিয়ালাইজ
function initSheets() {
  getOrCreateSheet("members", ["id", "name", "phone", "group", "username", "password", "role", "avatar", "joinDate", "active"]);
  getOrCreateSheet("monthly_dues", ["id", "memberId", "month", "amount", "status", "paidDate", "receiver", "receiptUrl"]);
  getOrCreateSheet("annual_dues", ["id", "memberId", "year", "amount", "status", "paidDate", "receiver", "receiptUrl"]);
  getOrCreateSheet("special_dues", ["id", "memberId", "title", "amount", "status", "paidDate", "receiver", "receiptUrl"]);
  getOrCreateSheet("expenses", ["id", "description", "amount", "date", "category", "approvedBy"]);
  getOrCreateSheet("settings", ["key", "value"]);
  
  // ডিফল্ট অ্যাডমিন তৈরি
  var membersSheet = getSpreadsheet().getSheetByName("members");
  if (membersSheet.getLastRow() <= 1) {
    membersSheet.appendRow([
      generateId(), "অ্যাডমিন", "০১৭০০-০০০০০০", "দল-১", "admin", "admin123", "admin", "অ", "01/01/2024", true
    ]);
  }
  
  // ডিফল্ট সেটিংস
  var settingsSheet = getSpreadsheet().getSheetByName("settings");
  if (settingsSheet.getLastRow() <= 1) {
    settingsSheet.appendRow(["monthlyAmount", "500"]);
    settingsSheet.appendRow(["orgName", "সমিতি ম্যানেজার"]);
    settingsSheet.appendRow(["orgDescription", "আপনার সমিতি, আপনার নিয়ন্ত্রণে"]);
  }
}

function generateId() {
  return Utilities.getUuid().substring(0, 8);
}

// শিট থেকে ডাটা পড়া
function sheetToArray(sheetName) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  return data.map(function(row) {
    var obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });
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
      case "getMonthlyDues": result = filterByMember("monthly_dues", body.memberId); break;
      case "addMonthlyDue": result = handleAddRow("monthly_dues", body.due); break;
      case "updateMonthlyDue": result = handleUpdateRow("monthly_dues", body.id, body.due); break;
      case "getAnnualDues": result = filterByMember("annual_dues", body.memberId); break;
      case "addAnnualDue": result = handleAddRow("annual_dues", body.due); break;
      case "updateAnnualDue": result = handleUpdateRow("annual_dues", body.id, body.due); break;
      case "getSpecialDues": result = filterByMember("special_dues", body.memberId); break;
      case "addSpecialDue": result = handleAddRow("special_dues", body.due); break;
      case "updateSpecialDue": result = handleUpdateRow("special_dues", body.id, body.due); break;
      case "getExpenses": result = sheetToArray("expenses"); break;
      case "addExpense": result = handleAddRow("expenses", body.expense); break;
      case "getSettings": result = handleGetSettings(); break;
      case "getMemberSummary": result = handleMemberSummary(body.memberId); break;
      case "getFinanceSummary": result = handleFinanceSummary(); break;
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

// ===== লগইন =====
function handleLogin(username, password) {
  var members = sheetToArray("members");
  var member = members.find(function(m) {
    return (m.username === username || m.phone === username) && m.password === password;
  });
  if (member) {
    return { success: true, member: member };
  }
  return { success: false, error: "ভুল ইউজারনেম বা পাসওয়ার্ড" };
}

// ===== সদস্য যোগ =====
function handleAddMember(member) {
  var sheet = getSpreadsheet().getSheetByName("members");
  var id = generateId();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var row = headers.map(function(h) {
    if (h === "id") return id;
    return member[h] || "";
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
  var idCol = headers.indexOf("id");
  
  for (var i = 0; i < data.length; i++) {
    if (data[i][idCol] === id) {
      headers.forEach(function(h, colIdx) {
        if (updates[h] !== undefined) {
          sheet.getRange(i + 2, colIdx + 1).setValue(updates[h]);
        }
      });
      return Object.assign({}, sheetToArray("members").find(function(m) { return m.id === id; }));
    }
  }
  throw new Error("সদস্য পাওয়া যায়নি");
}

// ===== জেনেরিক রো যোগ =====
function handleAddRow(sheetName, data) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  var id = generateId();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var row = headers.map(function(h) {
    if (h === "id") return id;
    return data[h] || "";
  });
  sheet.appendRow(row);
  data.id = id;
  return data;
}

// ===== জেনেরিক রো আপডেট =====
function handleUpdateRow(sheetName, id, updates) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var idCol = headers.indexOf("id");
  
  for (var i = 0; i < data.length; i++) {
    if (data[i][idCol] === id) {
      headers.forEach(function(h, colIdx) {
        if (updates[h] !== undefined) {
          sheet.getRange(i + 2, colIdx + 1).setValue(updates[h]);
        }
      });
      return sheetToArray(sheetName).find(function(r) { return r.id === id; });
    }
  }
  throw new Error("ডাটা পাওয়া যায়নি");
}

// ===== মেম্বার ফিল্টার =====
function filterByMember(sheetName, memberId) {
  var all = sheetToArray(sheetName);
  if (!memberId) return all;
  return all.filter(function(r) { return r.memberId === memberId; });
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
  var monthly = filterByMember("monthly_dues", memberId);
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
  var monthly = sheetToArray("monthly_dues").filter(function(m) { return m.status === "paid"; });
  var annual = sheetToArray("annual_dues").filter(function(a) { return a.status === "paid"; });
  var special = sheetToArray("special_dues").filter(function(s) { return s.status === "paid"; });
  var expenses = sheetToArray("expenses");
  
  var totalIncome = 0;
  monthly.forEach(function(m) { totalIncome += Number(m.amount); });
  annual.forEach(function(a) { totalIncome += Number(a.amount); });
  special.forEach(function(s) { totalIncome += Number(s.amount); });
  
  var totalExpense = 0;
  expenses.forEach(function(e) { totalExpense += Number(e.amount); });
  
  return {
    totalBalance: totalIncome - totalExpense,
    cashInHand: Math.round((totalIncome - totalExpense) * 0.3),
    bankBalance: Math.round((totalIncome - totalExpense) * 0.7),
    totalIncome: totalIncome,
    totalExpense: totalExpense,
    recentTransactions: []
  };
}
