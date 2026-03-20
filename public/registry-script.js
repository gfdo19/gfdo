function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var action = data.action;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheets()[0];
    
    // Create headers if empty or migrate old headers
    var headers = sheet.getLastRow() > 0 ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0] : [];
    var expectedHeaders = ["Code", "Name", "Script URL", "Created At", "Auto ID", "Backend Type", "MySQL API URL", "MySQL API Token", "Dual Sync", "File Storage", "License Key", "License Type", "License Expires At"];
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(expectedHeaders);
      headers = expectedHeaders;
    } else {
      // Add missing columns to existing sheet
      for (var h = 0; h < expectedHeaders.length; h++) {
        if (headers.indexOf(expectedHeaders[h]) === -1) {
          var nextCol = headers.length + 1;
          sheet.getRange(1, nextCol).setValue(expectedHeaders[h]);
          headers.push(expectedHeaders[h]);
        }
      }
    }
    
    // Helper: get column index by header name (0-based)
    function colIdx(name) {
      return headers.indexOf(name);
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
        if (rows[i][colIdx("Code")] === code) {
          return createResponse({
            script_url: rows[i][colIdx("Script URL")] || '',
            name: rows[i][colIdx("Name")] || '',
            backend_type: rows[i][colIdx("Backend Type")] || '',
            mysql_api_url: rows[i][colIdx("MySQL API URL")] || '',
            mysql_api_token: rows[i][colIdx("MySQL API Token")] || '',
            dual_sync: rows[i][colIdx("Dual Sync")] === true || rows[i][colIdx("Dual Sync")] === 'true',
            file_storage: rows[i][colIdx("File Storage")] || 'google_drive',
            license_key: rows[i][colIdx("License Key")] || '',
            license_type: rows[i][colIdx("License Type")] || '',
            license_expires_at: rows[i][colIdx("License Expires At")] || ''
          });
        }
      }
      return createResponse({ error: "সমিতি কোডটি পাওয়া যায়নি" }, true);
    }
    
    // update_config: কনফিগ আপডেট করে (backend_type, mysql_api_url, etc.)
    if (action === "update_config") {
      var code = data.code.toUpperCase().trim();
      var config = data.config || {};
      var rows = sheet.getDataRange().getValues();
      
      for (var i = 1; i < rows.length; i++) {
        if (rows[i][colIdx("Code")] === code) {
          var rowNum = i + 1; // 1-indexed for sheet
          if (config.backend_type !== undefined && colIdx("Backend Type") >= 0)
            sheet.getRange(rowNum, colIdx("Backend Type") + 1).setValue(config.backend_type);
          if (config.mysql_api_url !== undefined && colIdx("MySQL API URL") >= 0)
            sheet.getRange(rowNum, colIdx("MySQL API URL") + 1).setValue(config.mysql_api_url);
          if (config.mysql_api_token !== undefined && colIdx("MySQL API Token") >= 0)
            sheet.getRange(rowNum, colIdx("MySQL API Token") + 1).setValue(config.mysql_api_token);
          if (config.dual_sync !== undefined && colIdx("Dual Sync") >= 0)
            sheet.getRange(rowNum, colIdx("Dual Sync") + 1).setValue(config.dual_sync ? 'true' : 'false');
          if (config.file_storage !== undefined && colIdx("File Storage") >= 0)
            sheet.getRange(rowNum, colIdx("File Storage") + 1).setValue(config.file_storage);
          if (config.license_key !== undefined && colIdx("License Key") >= 0)
            sheet.getRange(rowNum, colIdx("License Key") + 1).setValue(config.license_key);
          if (config.license_type !== undefined && colIdx("License Type") >= 0)
            sheet.getRange(rowNum, colIdx("License Type") + 1).setValue(config.license_type);
          if (config.license_expires_at !== undefined && colIdx("License Expires At") >= 0)
            sheet.getRange(rowNum, colIdx("License Expires At") + 1).setValue(config.license_expires_at);
          return createResponse({ success: true });
        }
      }
      return createResponse({ error: "সমিতি কোড পাওয়া যায়নি" }, true);
    }
    
    if (action === "get_all") {
      var rows = sheet.getDataRange().getValues();
      var result = [];
      for (var i = 1; i < rows.length; i++) {
        result.push({
          code: rows[i][colIdx("Code")] || rows[i][0],
          name: rows[i][colIdx("Name")] || rows[i][1],
          script_url: rows[i][colIdx("Script URL")] || rows[i][2],
          createdAt: rows[i][colIdx("Created At")] ? rows[i][colIdx("Created At")].toString() : '',
          auto_id: rows[i][colIdx("Auto ID")] || '',
          backend_type: rows[i][colIdx("Backend Type")] || '',
          mysql_api_url: rows[i][colIdx("MySQL API URL")] || '',
          mysql_api_token: rows[i][colIdx("MySQL API Token")] || '',
          dual_sync: rows[i][colIdx("Dual Sync")] === true || rows[i][colIdx("Dual Sync")] === 'true',
          file_storage: rows[i][colIdx("File Storage")] || 'google_drive',
          license_key: rows[i][colIdx("License Key")] || '',
          license_type: rows[i][colIdx("License Type")] || '',
          license_expires_at: rows[i][colIdx("License Expires At")] || ''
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
