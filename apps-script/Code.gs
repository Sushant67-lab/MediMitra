/**
 * MediMitra Direct Email Dispatcher (Google Apps Script)
 *
 * Deploy once from sushantabc122@gmail.com at https://script.google.com:
 * 1. Paste this code into Code.gs and save.
 * 2. Click Deploy -> New deployment -> Select type: Web app.
 * 3. Execute as: Me (sushantabc122@gmail.com)
 * 4. Who has access: Anyone
 * 5. Copy the Web app URL (ends with /exec) into .env as VITE_APPS_SCRIPT_EMAIL_URL=...
 *    and run `npm run build` so GitHub Pages (docs/) sends directly from sushantabc122@gmail.com.
 */
function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);

    var recipientEmail = String(payload.recipientEmail || '').trim();
    var reportId = String(payload.reportId || '').trim();
    var subject = String(payload.subject || 'MediMitra Digital Medical Report').trim();
    var textBody = String(payload.textBody || '');
    var htmlBody = String(payload.htmlBody || '');
    var pdfBase64 = String(payload.pdfBase64 || '').replace(/\s+/g, '');

    if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
      return jsonResponse({ sent: false, error: 'Invalid recipient email address.' });
    }
    if (!reportId || !/^MM-[a-zA-Z0-9_-]{3,60}$/.test(reportId)) {
      return jsonResponse({ sent: false, error: 'Invalid MediMitra report ID.' });
    }

    var options = {
      name: 'MediMitra Health',
      htmlBody: htmlBody || undefined
    };

    if (pdfBase64 && pdfBase64.length <= 2800000) {
      var decodedBytes = Utilities.base64Decode(pdfBase64);
      var pdfBlob = Utilities.newBlob(
        decodedBytes,
        'application/pdf',
        'MediMitra_Report_' + reportId + '.pdf'
      );
      options.attachments = [pdfBlob];
    }

    GmailApp.sendEmail(recipientEmail, subject, textBody, options);
    return jsonResponse({ sent: true, provider: 'apps-script' });
  } catch (err) {
    return jsonResponse({
      sent: false,
      error: err && err.message ? String(err.message) : 'Failed to send email via Gmail.'
    });
  }
}

function doGet() {
  return jsonResponse({ ok: true, service: 'medimitra-mailer' });
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
