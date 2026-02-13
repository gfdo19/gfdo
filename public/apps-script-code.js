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

// শিট ইনিশিয়ালাইজ - আপডেটেড হেডার সহ
function initSheets() {
  getOrCreateSheet("members", [
    "id", "memberId", "name", "phone", "email", "photo", "nidCard",
    "dateOfBirth", "group", "assignedAdmin", 
    "nomineeName", "nomineePhone", "nomineeNid", "nomineeRelationship",
    "username", "password", "role", "avatar", "joinDate", "active", "agreementPaper"
  ]);
  getOrCreateSheet("monthly_dues", ["id", "memberId", "month", "amount", "status", "paidDate", "receiver", "receiptUrl"]);
  getOrCreateSheet("annual_dues", ["id", "memberId", "year", "amount", "status", "paidDate", "receiver", "receiptUrl"]);
  getOrCreateSheet("special_dues", ["id", "memberId", "title", "amount", "status", "paidDate", "receiver", "receiptUrl"]);
  getOrCreateSheet("expenses", ["id", "description", "amount", "date", "category", "approvedBy"]);
  getOrCreateSheet("investments", ["id", "description", "amount", "date", "type", "status", "returnAmount", "returnDate", "approvedBy"]);
  getOrCreateSheet("settings", ["key", "value"]);
  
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
      group: "দল-১",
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
}

function generateId() {
  return Utilities.getUuid().substring(0, 8);
}

// শিট থেকে ডাটা পড়া - নমিনি তথ্য অবজেক্ট হিসেবে রিটার্ন
function sheetToArray(sheetName) {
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
      case "getInvestments": result = sheetToArray("investments"); break;
      case "addInvestment": result = handleAddRow("investments", body.investment); break;
      case "updateInvestment": result = handleUpdateRow("investments", body.id, body.investment); break;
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
    // পাসওয়ার্ড রিটার্ন করবেন না নিরাপত্তার জন্য
    var safeMember = JSON.parse(JSON.stringify(member));
    delete safeMember.password;
    return { success: true, member: safeMember };
  }
  return { success: false, error: "ভুল ইউজারনেম বা পাসওয়ার্ড" };
}

// ===== সদস্য যোগ - নমিনি অবজেক্ট থেকে ফ্ল্যাট ফিল্ডে রূপান্তর =====
function handleAddMember(member) {
  var sheet = getSpreadsheet().getSheetByName("members");
  var id = generateId();
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  // নমিনি অবজেক্ট থেকে ফ্ল্যাট ফিল্ডে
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

// ===== সদস্য আপডেট - নমিনি সাপোর্ট সহ =====
function handleUpdateMember(id, updates) {
  var sheet = getSpreadsheet().getSheetByName("members");
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  var idCol = headers.indexOf("id");
  
  // নমিনি অবজেক্ট থেকে ফ্ল্যাট ফিল্ডে
  var flatUpdates = JSON.parse(JSON.stringify(updates));
  if (flatUpdates.nominee) {
    flatUpdates.nomineeName = flatUpdates.nominee.name || "";
    flatUpdates.nomineePhone = flatUpdates.nominee.phone || "";
    flatUpdates.nomineeNid = flatUpdates.nominee.nidCard || "";
    flatUpdates.nomineeRelationship = flatUpdates.nominee.relationship || "";
    delete flatUpdates.nominee;
  }
  
  for (var i = 0; i < data.length; i++) {
    if (data[i][idCol] === id) {
      headers.forEach(function(h, colIdx) {
        if (flatUpdates[h] !== undefined) {
          sheet.getRange(i + 2, colIdx + 1).setValue(flatUpdates[h]);
        }
      });
      return sheetToArray("members").find(function(m) { return m.id === id; });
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

// ===== আর্থিক সামারি - ইনভেস্টমেন্ট সহ =====
function handleFinanceSummary() {
  var monthly = sheetToArray("monthly_dues").filter(function(m) { return m.status === "paid"; });
  var annual = sheetToArray("annual_dues").filter(function(a) { return a.status === "paid"; });
  var special = sheetToArray("special_dues").filter(function(s) { return s.status === "paid"; });
  var expenses = sheetToArray("expenses");
  var investments = sheetToArray("investments");
  
  var totalIncome = 0;
  monthly.forEach(function(m) { totalIncome += Number(m.amount); });
  annual.forEach(function(a) { totalIncome += Number(a.amount); });
  special.forEach(function(s) { totalIncome += Number(s.amount); });
  
  var totalExpense = 0;
  expenses.forEach(function(e) { totalExpense += Number(e.amount); });
  
  var totalInvestment = 0;
  var totalReturn = 0;
  investments.forEach(function(inv) { 
    totalInvestment += Number(inv.amount); 
    totalReturn += Number(inv.returnAmount || 0);
  });
  
  var netBalance = totalIncome - totalExpense - totalInvestment + totalReturn;
  
  return {
    totalBalance: netBalance,
    cashInHand: Math.round(netBalance * 0.3),
    bankBalance: Math.round(netBalance * 0.7),
    totalIncome: totalIncome,
    totalExpense: totalExpense,
    totalInvestment: totalInvestment,
    totalReturn: totalReturn,
    recentTransactions: []
  };
}

// ===== ফাইল আপলোড - Google Drive এ সংরক্ষণ =====
function handleUploadFile(base64Data, fileName, mimeType, memberId, fileType) {
  // মূল ফোল্ডার খুঁজুন বা তৈরি করুন
  var rootFolderName = "সমিতি ম্যানেজার ফাইল";
  var folders = DriveApp.getFoldersByName(rootFolderName);
  var rootFolder = folders.hasNext() ? folders.next() : DriveApp.createFolder(rootFolderName);
  
  // সদস্য ফোল্ডার
  var memberFolderName = "সদস্য-" + memberId;
  var memberFolders = rootFolder.getFoldersByName(memberFolderName);
  var memberFolder = memberFolders.hasNext() ? memberFolders.next() : rootFolder.createFolder(memberFolderName);
  
  // ফাইল তৈরি করুন
  var blob = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, fileName);
  var file = memberFolder.createFile(blob);
  
  // পাবলিক অ্যাক্সেস দিন
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  
  var fileId = file.getId();
  var url = "https://drive.google.com/uc?id=" + fileId;
  
  return { url: url, fileId: fileId };
}
