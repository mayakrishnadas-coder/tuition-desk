# Tuition Desk – one-time setup (about 15 minutes)

Do all of this on a computer, signed in to Google as **mayakrishnadas@gmail.com**.

## 1. Create the data sheet
1. Open **https://sheets.new**.
2. Name it **Tuition Desk Data**.

## 2. Add the backend script
1. In the sheet, go to **Extensions → Apps Script**.
2. Delete everything in `Code.gs`. Paste in the contents of [`apps-script/Code.gs`](apps-script/Code.gs) (open it, click **Raw**, then select all and copy).
3. Click the ⚙ **Project Settings** gear on the left and tick **Show "appsscript.json" manifest file in editor**.
4. Go back to the **Editor** (`< >` icon) and open `appsscript.json`. Replace everything in it with [`apps-script/appsscript.json`](apps-script/appsscript.json). This turns on Google Calendar, which the Meet links need.
5. Press **Ctrl+S** to save.

## 3. Add the free AI key (for notes, tests and quick answers)
1. Open **https://aistudio.google.com/apikey** and click **Create API key**. Copy the key.
2. In Apps Script, go to ⚙ **Project Settings → Script properties → Add script property**.
   - Property: `GEMINI_API_KEY`
   - Value: the key you just copied
3. Click **Save script properties**.

## 4. Run setup once
1. In the Editor, pick **setup** in the function dropdown at the top, then click **▶ Run**.
2. Google asks for permission:
   1. Click **Review permissions** and choose mayakrishnadas@gmail.com.
   2. Click **Advanced → Go to Tuition Desk (unsafe)**. It says "unsafe" only because it's your own script.
   3. Click **Allow**.
3. In the **Execution log** at the bottom, copy the **SECRET KEY**.

Setup also creates two Drive folders: **Tuition Reference Books** and **Tuition Desk Shared**.

## 5. Publish the backend
1. Click **Deploy → New deployment**.
2. Click ⚙ next to "Select type" and choose **Web app**.
3. Set:
   - **Execute as:** Me (mayakrishnadas@gmail.com)
   - **Who has access:** Anyone
4. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

## 6. Connect the page
1. Open **https://mayakrishnadas-coder.github.io/tuition-desk/** and go to **Settings**.
2. Paste the Web app URL and the secret key, then click **Save & connect**. It should say *Connected*.
3. Fill in your name and phone under **Tutor**.

## 7. Reference books
Upload textbook and guide PDFs into **Drive → Tuition Reference Books**. A sub-folder for each class and subject works well, for example `Class 7 / Mathematics`. Then, in **Notes & Papers**, click **↻ Books**. Text PDFs give better results than scanned photos.

## 8. Chrome
Sign in to Chrome with mayakrishnadas@gmail.com. "Start class" then opens Meet as the host.

---

### If you change the script later
Go to **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**. The URL stays the same.

---

### Live class (student view window)
- No setup is needed. Start it from **Whiteboard → Start live class**, or from **▶ Start class** on Today.
- The student needs the link sent on WhatsApp. It works in Chrome or Safari on a phone or laptop. They should tap **Join class** and allow the camera and microphone.
- Keep the Tuition Desk tab open and in front during class.
- If a student can't connect on their mobile data, ask them to use Wi-Fi, or use the Google Meet button. If that keeps happening, add a TURN relay server in **Settings → Live class network**. A free account at metered.ca works.
