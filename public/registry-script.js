function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var action = data.action;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheets()[0];
    
    // Create headers if empty
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["Code", "Name", "Script URL", "Created At", "Auto ID"]);
    }
    
    if (action === "register") {
      var code = data.code.toUpperCase().trim();
      var name = data.name.trim();
      var url = data.script_url.trim();
      
      var rows = sheet.getDataRange().getValues();
      
      // Check for duplicate code
      for (var i = 1; i < rows.length; i++) {
        if (rows[i][0] === code) {
          return createResponse({ error: "এই সমিতি কোড ('" + code + "') আগে থেকেই ব্যবহৃত হয়েছে। অন্য একটি ইউনিক কোড ব্যবহার করুন।" }, true);
        }
      }
      
      // Generate auto ID (e.g. SM-0001)
      var autoId = "SM-" + String(sheet.getLastRow()).padStart(4, "0");
      
      sheet.appendRow([code, name, url, new Date(), autoId]);
      
      return createResponse({ success: true, auto_id: autoId });
    }
    
    if (action === "check_code") {
      var code = data.code.toUpperCase().trim();
      var rows = sheet.getDataRange().getValues();
      
      for (var i = 1; i < rows.length; i++) {
        if (rows[i][0] === code) {
          return createResponse({ exists: true, name: rows[i][1] });
        }
      }
      return createResponse({ exists: false });
    }
    
    if (action === "generate_code") {
      var rows = sheet.getDataRange().getValues();
      var existingCodes = {};
      for (var i = 1; i < rows.length; i++) {
        existingCodes[rows[i][0]] = true;
      }
      
      // Generate a random 4-6 char uppercase code
      var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      var newCode;
      var attempts = 0;
      do {
        newCode = "";
        var len = 4 + Math.floor(Math.random() * 3); // 4-6 chars
        for (var j = 0; j < len; j++) {
          newCode += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        attempts++;
      } while (existingCodes[newCode] && attempts < 100);
      
      return createResponse({ code: newCode });
    }
    
    if (action === "lookup") {
      var code = data.code.toUpperCase().trim();
      var rows = sheet.getDataRange().getValues();
      
      for (var i = 1; i < rows.length; i++) {
        if (rows[i][0] === code) {
          return createResponse({ script_url: rows[i][2], name: rows[i][1] });
        }
      }
      return createResponse({ error: "সমিতি কোডটি পাওয়া যায়নি" }, true);
    }
    
    if (action === "get_all") {
      var rows = sheet.getDataRange().getValues();
      var result = [];
      for (var i = 1; i < rows.length; i++) {
        result.push({
          code: rows[i][0],
          name: rows[i][1],
          script_url: rows[i][2],
          createdAt: rows[i][3] ? rows[i][3].toString() : '',
          auto_id: rows[i][4] || ''
        });
      }
      return createResponse(result);
    }
    
    return createResponse({ error: "Invalid action" }, true);
    
  } catch (err) {
    return createResponse({ error: err.toString() }, true);
  }
}

function createResponse(data, isError) {
  var output = { result: isError ? null : data, error: isError ? (data.error || data) : null };
  return ContentService.createTextOutput(JSON.stringify(output))
    .setMimeType(ContentService.MimeType.JSON);
}
