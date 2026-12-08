/**
 * Mood Self-Check: anonymous answer storage in a Google Sheet.
 * Paste this into Extensions > Apps Script of your Google Sheet, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). Copy the Web app URL into config.js.
 * The app sends no name, email, phone number or IP address, and this script does not record any.
 */
const SHEET_NAME = "responses";
// Leave empty if you opened this script from the sheet (Extensions > Apps Script).
// If you made the script at script.google.com instead, paste the sheet's ID here
// (the long code in the sheet's link between /d/ and /edit).
const SHEET_ID = "";
const HEADERS = [
  "received_utc", "submitted_utc", "app_version", "type", "record_id", "pair_id",
  "C3", "S1", "S2", "S3", "S4", "B1", "B2", "B3", "B4", "E1", "E2", "E3", "T1", "T2", "T3", "T4",
  "main_score", "main_result", "score_tuned_random_forest", "score_random_forest", "score_extra_trees",
  "score_soft_voting_ensemble", "score_svm", "score_temporal_rf",
  "phq9_1", "phq9_2", "phq9_3", "phq9_4", "phq9_5", "phq9_6", "phq9_7", "phq9_8", "phq9_9",
  "phq9_total", "phq9_band", "phq9_difficulty", "self_rating"
];
const TYPES = ["thesis", "phq9", "self_rating"];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const raw = (e && e.postData && e.postData.contents) || "";
    if (raw.length > 10000) return reply("too large");
    const d = JSON.parse(raw);
    if (TYPES.indexOf(d.type) < 0) return reply("ignored");
    const sh = getSheet();
    const row = HEADERS.map(function (h) {
      if (h === "received_utc") return new Date().toISOString().slice(0, 16).replace("T", " ");
      const v = d[h];
      return v === undefined || v === null ? "" : String(v).slice(0, 500);
    });
    sh.appendRow(row);
    return reply("ok");
  } catch (err) {
    return reply("error: " + err.message);
  } finally {
    lock.releaseLock();
  }
}

function getSheet() {
  const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("No sheet: open this script from the sheet, or fill in SHEET_ID.");
  const sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) { sh.appendRow(HEADERS); sh.setFrozenRows(1); }
  return sh;
}

// Open the web app URL in a browser to check the setup. Add ?test=1 to the URL to write one test row.
function doGet(e) {
  try {
    const sh = getSheet();
    if (e && e.parameter && e.parameter.test === "1") {
      sh.appendRow(HEADERS.map(function (h) {
        return h === "received_utc" ? new Date().toISOString().slice(0, 16).replace("T", " ") : h === "type" ? "test" : "";
      }));
      return reply("OK: a test row was added to the '" + SHEET_NAME + "' tab of " + sh.getParent().getName() + ".");
    }
    return reply("Mood Self-Check storage is running. Saving to the '" + SHEET_NAME + "' tab of " + sh.getParent().getName() + ".");
  } catch (err) {
    return reply("Setup problem: " + err.message);
  }
}
function reply(t) { return ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.TEXT); }
