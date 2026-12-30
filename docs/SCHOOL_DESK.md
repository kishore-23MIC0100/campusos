# School desk review guide

Open **School desk** from a signed-in dashboard, or search for an individual tool with Ctrl+K or Command+K. The API decides which tools are available. Use an isolated development or staging database for review. A Vercel preview URL alone does not establish database isolation.

## What to try

| Role | Workflow |
| --- | --- |
| School or executive administrator | Create an enquiry, record an offer, then enrol with a unique admission number. Review follow-ups and collections by branch. Use **Family access** to link verified logins. |
| Teacher | Plan a lesson for an assigned class. Mark it covered with a recap and optional HTTPS recording link. Review a printed answer sheet, score it and publish. Set a practice goal on the progress card. |
| Student | Read lesson summaries and scores, add a self-reflection, check issued resources and submit a help request. |
| Parent | Switch children, add feedback, print a term card or fee receipt, review permissions and check the bus register. |
| Staff | Check in and out, approve a visit as host, acknowledge an appraisal or ask the office a question. An administrator can delegate admissions, gate, transport or resource duties. |

### Account setup

Use the local development database described in the README. Verify identity before linking a login. In **Family access**, connect a pending student request to the existing enrolment before approving it in **Users & Access**. A login already tied to another profile cannot be reassigned here. Link an approved parent account to each child separately. Removing a parent link removes that child's access through the account. A school administrator can enrol from an offer. Delegated admissions staff can manage enquiries.

### Payments

An administrator issues a charge and records payments already received. Use a unique transaction or cash voucher number. A partial payment creates a printable receipt and reduces the balance. The family cannot mark its own invoice paid. UPI and bank transfers are payment methods recorded in this ledger. The app does not move money.

**Reconcile** takes up to 500 lines of comma-separated reference and rupee amount pairs without a header. For example, enter `TRANSFER123,8500.00`. References are trimmed and matched without regard to case. Amounts must match exactly in paise. A match changes reconciliation status only. The operation applies across branches. Cash receipts are matched when recorded. The collections CSV reflects the selected branch and student. Check the saved reference carefully before confirming a receipt. Refunds, voids, payment gateways, automatic bank feeds and Tally posting are outside this release.

### Academic workflows

- **Question papers** draws from the signed-in educator's own questions for a grade and subject. It cycles available difficulty levels and favours a mix of Bloom categories. Check the topics and total marks before printing.
- **Answer review** runs Tesseract English OCR on demand in the browser using same-origin assets. Use a PNG or JPG up to 8 MB and 16 megapixels. Printed text is more reliable than handwriting. The teacher checks the original, awards marks against criteria and confirms publication. The saved result and rubric summary go to Performance. The image and working transcript stay in the browser.
- **Progress cards** show averages of normalised scores for a term. Teachers review the suggested practice goal, assess three life skills and can summarise classroom peer feedback. Students and parents write under their own accounts. There is no peer-to-peer student directory. Term labels use the existing results register. Check year boundaries before reusing term labels across academic years.
- **Class cover** uses approved leave and timetables, including legacy names that can be linked to a single educator. Check subject suitability before assigning. The teacher sees the assignment under Class cover. The weekly timetable is preserved.
- **Needs attention** lists outstanding amounts past their due dates and attendance below 75% across the latest 5 to 20 non-excused records. These are review prompts. No model predicts dropout or makes decisions about pupils. Recording an absence or correcting one triggers an in-app notice.

### Campus operations

A gate operator requests a daily visitor pass. A different signed-in host approves or declines it. Only a gate operator or administrator admits the visitor, prints the pass and records departure. For resources, issue a unique book, equipment, uniform or bed code, then record its return or release. The register rejects duplicate active allocations.

Link riders through **Transport** first. The bus register skips legacy allocations with a conflicting student name. Reallocate those through Transport. Operators confirm pickup and drop-off. Families see their assigned routes and receive in-app updates. Grant bus duty only to personnel authorised for the school's entire fleet. Branch fields are reporting filters within one institution, not isolated tenants.

## Server configuration

All options are server-side. Leave them blank or disabled until the school is ready. Never put record keys into Vite variables, the repository or client logs.

| Setting | Effect |
| --- | --- |
| `SCHOOL_RECORD_KEY` | Supply 32 random bytes encoded as 64 hexadecimal characters to store APAAR identifiers or counselling notes. Use a separate managed key for each environment. Keep a recoverable copy separately. Changing this value without re-encrypting existing records makes them unreadable. |
| `SCHOOL_COUNSELLOR_IDS` | Comma-separated STAFF login account IDs. Only these accounts can open or add confidential notes. Administrator access alone does not grant access. Reads by pupil and writes are audited. |
| `SCHOOL_CHECKIN_ZONE` | Optional `latitude,longitude,radiusMetres` with a positive radius up to 5,000 metres. A check-in requires the device to report a position inside this boundary. Staff coordinates are discarded after checking. Browser location is a self-reported signal. |
| `SCHOOL_BUS_LOCATION_ENABLED` | Set to `true` for operator-initiated foreground sharing over HTTPS. Requires location permission on the bus device. Use **Stop sharing** before leaving the bus. |

While sharing, an open operator page requests an updated position approximately every 45 seconds. The family view polls every 30 seconds while visible. Only the latest position per route is stored. Positions older than two minutes are excluded from API responses. Stopping clears the record. Closing the page can leave a stale record in storage until it is cleared or replaced. Review retention and backups before enabling. Opening the optional map passes the coordinates to OpenStreetMap. Test on the actual school devices and network before operational use.

The API stores additional records in the existing versioned database document. Older snapshots load with an empty desk collection. Writes use the existing transaction and audit infrastructure. The data adapter serialises requests in PostgreSQL. Benchmark document size, query time and location polling with real expected enrolment before expanding.

## Privacy and release boundaries

APAAR entry requires a linked parent's consent and the record key. Ordinary reads return a masked value. An explicit administrator export includes consented identifiers. Withdrawal removes the active identifier. Other erasure requests require manual review and action before the administrator records the outcome. Deletion from backups and external systems is separate. Reporting CSVs and holistic cards require school review against current submission templates.

This branch provides in-app communications and a human help desk. It does not connect WhatsApp Business, automated voice calls, external AI services, biometric or RFID readers, gate cameras, dedicated GPS equipment or route optimisation. Automated ESI rules, full timetable generation and institution-wide data migration remain separate work. No regulatory certification, system-wide encryption guarantee or measured workload reduction is claimed. Review safeguarding, key management, infrastructure encryption, retention, payroll rules and institutional policies before live use.

Run `npm run setup`, `npm run check` and `npm run audit`. Exercise the workflows above with fictional data, including denied actions. Verify staging isolation and a restorable backup before any production release.
