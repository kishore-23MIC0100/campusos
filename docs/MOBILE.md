# Scholaxys Mobile

Open [the mobile site](https://campusos-sable.vercel.app/mobile/) or install the Android app. Choose the role assigned by your school, then sign in with your existing credentials. The mobile site and the full website share a browser session on the same origin. Android stores its session separately. Sign out on shared devices.

## Daily tasks

- Students can view attendance and lessons, submit written homework, see their timetable and check fees, progress and bus updates.
- Parents can choose a linked child in the register, view homework, fees and progress, and see bus updates.
- Teachers can mark attendance for an assigned class, see their schedule, publish lesson notes, review cover and manage their shift and leave.
- Staff can check in, request leave and approve visitors. Delegated admissions, transport and resource duties appear when granted.
- Both administrator roles can review leave, admissions, fees, visits, shifts, class cover and office requests.

The Updates tab shows the inbox and school notices. There are no background push notifications. Account includes sign-out, privacy information and a link to the help desk. Full administration, bulk work and printing remain available on the website. The Android app displays document previews.

## Build

1. Use Node 24 with the locked dependencies. From the repository root run `npm run setup` and `npm run check`. For the mobile client alone run `npm --prefix client run build:mobile`.
2. To inspect the page locally, run `npm run dev` and open the client at `/mobile/`. Use a separate local database. Never use production records for test writes.
3. Android Studio needs the Android 37.0 SDK, Build Tools 36 and a compatible JDK. Set ANDROID_HOME and JAVA_HOME if building from the command line.
4. From `android/` run `./gradlew :app:assembleDebug :app:lintRelease`. After every web change, rebuild the mobile client before packaging. The web build is in `client/dist/mobile`.
5. For a signed release provide SCHOLAXYS_UPLOAD_STORE (absolute path to the keystore with alias upload) and SCHOLAXYS_UPLOAD_PASSWORD through a private environment. Run `./gradlew :app:bundleRelease :app:assembleRelease`. Keep the upload key and credentials outside version control. Verify both signatures before distribution.

The Android application ID is `app.scholaxys.mobile`. The release bundles its own HTML, scripts, illustration and fonts. WebViewAssetLoader serves those files at the production origin. Only the HTTPS API supplies live records. Keep VITE_API_BASE unset. Updating the website alone does not update the bundled client. Increase versionCode for each Play upload.

## Before Play distribution

Use the sign-in help and privacy details in the app as a starting point for operational review. Publish a complete privacy policy with the school's actual contact, retention and deletion process and link it in the app and Play Console. Confirm the intended ages, Families requirements, data safety declarations, reviewer access and store listing. Provide dedicated review accounts backed by non-sensitive records. Never provide real pupil or staff credentials. Test on school devices, especially backgrounding, back navigation and any optional staff location workflows. See [School desk configuration](./SCHOOL_DESK.md).
