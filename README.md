# Tuition Desk

Online one-to-one tuition desk for Classes 4–9 (CBSE and Kerala State syllabus).

- **Tutor page:** https://mayakrishnadas-coder.github.io/tuition-desk/
- **Parent / student portal:** https://mayakrishnadas-coder.github.io/tuition-desk/portal.html

**Practice room:** https://mayakrishnadas-coder.github.io/tuition-desk/demo.html has sample students, a pretend student phone and a step-by-step guide. Nothing is sent anywhere.

Works on laptops and phones in Chrome, Edge or Safari.

## Basic features (on by default)
1. **Google Meet + WhatsApp:** create a Meet link (in mayakrishnadas@gmail.com) and send it to the parent.
2. **Whiteboard:** full marking tools for the tutor.
3. **Student view window** (`class.html`): the student opens their link and sees the class live.
4. **Whiteboard / Me / My screen toggle:** choose what the student sees. "My face in corner" puts your camera over the whiteboard.
5. **Share on the board:** pictures, PDFs, notes and video files.
6. **Attention watchdog:** raises an alarm if the student leaves the class screen, isn't in front of the camera, looks away, or turns the camera off.

Every other feature is optional and can be enabled or disabled in **Settings → Features**.

## All features
- **Today:** the day's classes from each student's timings. Start class opens Google Meet as mayakrishnadas@gmail.com plus that student's whiteboard. Mark present or absent in one tap.
- **Students:** register a student with class, syllabus, subjects, a learning level per subject, timings, parent name and WhatsApp number, and a Google Meet link created in Maya's Calendar. Each student's profile has progress, monthly attendance register, tests, documents, special-attention notes, report card and parent portal login.
- **Whiteboard:** pen, highlighter, eraser, shapes, text, laser pointer, ruled, graph and blackboard pages. Open PDF slides and write on them, add images, play YouTube or local videos. Present full screen, save as PNG or PDF. Boards are saved per student.
- **Notes & Papers:** AI-drafted key notes, exercises, homework, revision sheets and quizzes or tests. They're prepared at the student's level and can use your reference books from Drive. You edit them, then download an A4 PDF (Malayalam works too), show on the board, send to the parent, or assign as an online test.
- **Tests:** online tests (MCQs marked automatically, written answers marked by you) and marks from paper tests.
- **Quick answer (Ctrl+K):** search all saved notes instantly or ask AI during class. Use **Pop out** to keep it private while sharing the tab in Meet.
- **WhatsApp:** class summaries, absence notes, documents (Drive link), test links, results and report cards to parents.
- **Parent portal:** daily, weekly and monthly progress, tests (students take them here), documents, and the Join Meet button.

## Data
Everything is stored in Google Sheets and Drive in **mayakrishnadas@gmail.com** through the Apps Script in `apps-script/`. This repo only holds the page code. No student data is stored here.

Setup: see **[SETUP.md](SETUP.md)**.
