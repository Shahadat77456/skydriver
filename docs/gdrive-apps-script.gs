// Google Apps Script web app: receives a base64 ZIP and saves it to your Drive.
// Deploy: Extensions -> Apps Script -> New project -> paste this -> Deploy -> Web app.
// Set "Execute as: Me" and "Who has access: Anyone". Copy the /exec URL into Skydriver.
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const filename = body.filename || "skydriver-export.zip";
    const data = Utilities.base64Decode(body.data);
    const blob = Utilities.newBlob(data, "application/zip", filename);
    const file = DriveApp.createFile(blob);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, id: file.getId(), url: file.getUrl() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
