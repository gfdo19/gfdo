function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var action = data.action;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheets()[0];
    
    // Create headers if empty
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["Code", "Name", "Script URL", "Created At"]);
    }
    
    if (action === "register") {
      var code = data.code.toUpperCase().trim();
      var name = data.name.trim();
      var url = data.script_url.trim();
      
      var rows = sheet.getDataRange().getValues();
      var foundIndex = -1;
      
      for (var i = 1; i < rows.length; i++) {
        if (rows[i][0] === code) {
          foundIndex = i + 1;
          break;
        }
      }
      
      if (foundIndex > 0) {
        sheet.getRange(foundIndex, 2).setValue(name);
        sheet.getRange(foundIndex, 3).setValue(url);
      } else {
        sheet.appendRow([code, name, url, new Date()]);
      }
      
      return createResponse({ success: true });
    }
    
    if (action === "lookup") {
      var code = data.code.toUpperCase().trim();
      var rows = sheet.getDataRange().getValues();
      
      for (var i = 1; i < rows.length; i++) {
        if (rows[i][0] === code) {
          return createResponse({ script_url: rows[i][2], name: rows[i][1] });
        }
      }
      return createResponse({ error: "সমিতি কোডটি পাওয়া যায়নি" }, true);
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
