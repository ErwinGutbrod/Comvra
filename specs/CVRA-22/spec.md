# CVRA-22: Containerize the frontend and backend

## User story
As a developer, I want container images for the frontend and backend so that they run the same everywhere.

An **image** is a package with an app and everything it needs to run. A **container** is a running copy of an image. With both images, a PC needs only Docker to run Convra: no .NET, Node or Visual Studio.

## Scope / Out of scope
In scope:
- An image for the API, and one for the web app with a small web server. This server sends the built files to the browser, and forwards `/api` to the API.
- One documented command that builds the images and starts the whole app on a Windows PC with Docker Desktop, or on Linux. Another one stops it.
- Creating the tables when the app starts this way (Q1).
- Running the end-to-end tests of CVRA-21 against the images (Q3).
- The READMEs.

Out of scope:
- Publishing the images in a registry, which the ticket excludes. They are built on each computer.
- Kubernetes and a separate liveness address (CVRA-23), migrations in a deployment (CVRA-25), and AWS (CVRA-26).
- HTTPS, sign-in, and opening the app from another computer.
- Changes to screens, messages, endpoints or tables.

**The two ways to run Convra after this story:**

| | Daily development, as today | Full app from the images, new |
|---|---|---|
| Database | Compose, with `docker compose up -d --wait` | The same one (Q2) |
| API | Visual Studio or `dotnet run`, on port 5080 | Container, reached only through the web app |
| Web app | `npm start`, on port 5173 | Container, on port 8080 |
| Tables | `dotnet ef database update`, by hand | Created and updated by the start command (Q1) |
| A change in the code | Seen at once, or after restarting the API | Seen after running the start command again, which builds the images again |

**Assumptions.** These are small choices, settled here. Approving the spec approves them too.
- The address is `http://localhost:8080`. One setting in `.env` changes the port. It has a default, so an existing `.env` keeps working.
- Only this PC can open the app. The API has no port of its own on the PC.
- The app doesn't start by itself when Docker Desktop or Windows starts.
- The database keeps using the official `postgres:18` image without changes. "Non-root" in Jira is about the two images of this story and the step that creates the tables.
- The web server program, the base images and the names of the new files are chosen in the plan. The plan also lists every file outside `frontend/` and `backend/` for approval, such as `compose.yaml` and `ci.yml`.

## Acceptance criteria (Given / When / Then)
These follow the recommended answers to the open questions, given as (Q1) to (Q3). "The start command" and "the stop command" are the new ones for the full app. "The web address" is `http://localhost:8080`.

Jira criterion 1, multi-stage Dockerfiles for both:
- **AC1** Given a fresh clone and only Docker installed, when the images are built, then both build without .NET or Node on the computer. Each Dockerfile has a stage that builds and a final stage that runs.
- **AC2** Given the two final images, when their contents are listed, then they have no source code, .NET SDK, Node, `node_modules` or tests. They also have no `.env` or `.env.local` file and no password, even when those files exist in the folder that is built.

Jira criterion 2, non-root user:
- **AC3** Given the running app, when the user of each process in the API and web app containers is read, then none is root. The same is true for the step that creates the tables. Each image sets its user as a number, which lets Kubernetes check it in CVRA-23.

Jira criterion 3, the full app starts locally from the images:
- **AC4** Given a `.env` made as the README says and no database yet, when the start command is run from the repository root, in Windows PowerShell or Linux, then it ends without an error once the app is ready. The web address shows "There are no products yet." Nothing else has to be run. (Q1)
- **AC5** Given the running app, when a person adds, edits and deletes a product and an entry, then the screens and messages are the same as with `npm start`.
- **AC6** Given data saved in the app, when the stop command and then the start command are run, then the data is still there. The stop command leaves no container of the app running. Only the documented reset deletes the data.
- **AC7** Given a database whose tables are already up to date, when the start command is run, then no table or data changes. If a migration is missing, it is applied before the API starts. If a migration fails, the start command ends with an error, the new API doesn't start, and the README says where to read the reason. (Q1)
- **AC8** Given the API image alone and a database without tables, when the API starts, then it doesn't create or change any table, as approved in CVRA-14. (Q1)
- **AC9** Given `docker compose up`, with or without `-d --wait`, when it is run for daily development, then it starts only `database`, as today. The commands `docker compose down` and `docker compose down -v` still work when only the database is running.
- **AC10** Given the database, the API in Visual Studio on 5080 and the web app on 5173 all running, when the start command is run, then both ways work at the same time and show the same data. (Q2)

The web server, from the technical notes of the ticket:
- **AC11** Given the running app, when `/api/health` is opened at the web address, then the answer is the one of the API's `/health`. For any `/api/...` address, the API gets the same method, body and parameters, with `/api` removed only once. The browser gets the API's status and body unchanged, including errors 400, 404 and 409.
- **AC12** Given the web app open and the API container stopped, when the list is loaded or something is saved or deleted, then the screen shows the messages of CVRA-21 for "no clear answer". When the API starts again, "Try again" works without restarting the web app. This is also true if the API container was removed and created again.
- **AC13** Given a request that saves something, when the API fails or is slow, then the web server never sends that request a second time. Otherwise, an entry without a serial number could be added twice.
- **AC14** Given an address that isn't a file of the web app, such as `/other` or an old file in `/assets/`, when it is opened, then the answer is 404 and not the page. An unknown `/api/...` address gets the API's own 404.
- **AC15** Given a browser that opened the app before, when new images are started and the page is reloaded normally, then the new version is shown. The browser doesn't have to be cleaned.

Jira criterion 4, configuration at runtime:
- **AC16** Given the same web app image, when it is started twice with two different API addresses, then each container uses its own, without building again. A missing or wrong address stops the container, with a message in its log that names the setting.
- **AC17** Given the same API image, when it is started with other `POSTGRES_*` values, then it uses them, without building again. Without a password, it still starts, and `/health` is "Unhealthy", as today. It never reads a `.env` file.
- **AC18** Given a `.env` with `POSTGRES_PORT=15432`, or any other free port, when the start command is run, then the app works. That port is only for programs on the PC. Between containers, the API always uses 5432.
- **AC19** Given another port for the web app in `.env`, when the start command is run, then the app opens on that port. Without `POSTGRES_PASSWORD`, the command stops with the same message as today.
- **AC20** Given the running app, when its ports are listed, then all of them listen only on `127.0.0.1`.

Tests and documentation:
- **AC21** Given a pull request, when the check `e2e` runs, then it builds the images and runs the end-to-end flows of CVRA-21 against containers started from them. It has a test that fails if the `/api` rule is broken. The three checks keep their names, and the workflow still has no secrets. (Q3)
- **AC22** Given the end-to-end tests on a developer's computer, when they run, pass or fail, then AC10 to AC12 of CVRA-21 are still true: they don't touch the development data or read `.env`, the development app and the full app can keep running, and nothing stays behind. (Q3)
- **AC23** Given the check `e2e` on this story's pull request, when it ends, then the test report gives its measured time. It uses at most 4 billed minutes. If it needs more, the human decides before merging. (Q3)
- **AC24** Given the READMEs, when a developer reads them, then they explain when to use each of the two ways, how to start, update, stop and reset the full app, its settings, and how to read its logs. The existing test, build and check commands still pass.

## Edge cases
- **Stopping only half of the app:** in a trial with Docker Compose, services marked as optional kept running after a plain `docker compose down`. The full app needs its own stop command, and the README must say so. Its reset must also stop everything first.
- **The database isn't ready when the API starts:** the start command waits for the database, then for the tables, and then starts the API.
- **The database stops while the app runs:** the web app shows its error messages, and works again after the database returns. The first request can still fail, as the backend README already says.
- **Password changed in `.env` after the database was created:** the start command fails, because PostgreSQL keeps the old password. The backend README already has the two solutions.
- **Port 8080 in use or refused by Windows:** the start command shows Docker's error. The README says to change the setting.
- **`/health` as a sign that the app is ready:** it also depends on the database. It can be used to know when the start has finished, but must not be used to restart the API.
- **The first start on a PC:** it is slower and needs internet, because it downloads the base images and packages. Later starts use what is already there.
- **Line endings on Windows:** a script with Windows line endings fails inside a Linux container. `.gitattributes` already keeps LF. New scripts must follow it.
- **The rule for CVRA-23:** the web app container removes `/api`. The Kubernetes Ingress must not remove it again.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-28.

1. **Who creates the tables when the full app starts?** The API never does it, and its image has no tool for it. Without this step, a new database gives "The products could not be loaded." Recommended: the start command runs a small extra container, which applies the missing migrations and ends. Then the API starts.
   - Consequence: one command is enough, also on a PC without .NET. The rule of CVRA-14 stays: the API never changes tables, and you are the one who runs the command. But running it also updates the tables of your development database, if a migration is missing. CVRA-25 can probably reuse this container in Kubernetes.
   - Alternative: a separate command that you run by hand after the first start and after each new migration. Nothing changes in the tables without a specific command, but it is easy to forget, and then the lists fail.
2. **Does the full app use your development data, or its own?** Recommended: the same database and data.
   - Consequence: you see your products at once, there is one password and one reset, and it uses less memory. What you delete in the full app is also deleted in development.
   - Alternative: a separate database with its own data. You can try things without touching your development data, but it starts empty, needs another port or none, and has its own reset.
3. **Do the end-to-end tests use the images from now on?** CVRA-21 left this decision to this story. Recommended: yes, instead of the development server.
   - Consequence: every pull request proves that the images build, start and work together, as people will use them. **Estimate, not measured:** the check `e2e` goes from 2 billed minutes to 3 or 4. A run then costs 7 or 8 minutes instead of 6, so the 2,000 free minutes are enough for about 250 to 285 runs per month, instead of about 330. On your PC, the tests take longer after each change, because the images are built again. This is also the largest part of the test work in this story.
   - Alternative: keep the tests as they are, and check the images only by hand in this story. It costs no more minutes, but a later change can break the images without any warning. AC21 to AC23 would then be removed.

**What the human checks before merging**, on the Windows PC with Docker Desktop running:
1. Run `docker compose up -d --wait`. Docker Desktop shows only the database, as before.
2. Run the start command from the README. Open `http://localhost:8080`: your products are there.
3. Add a product with an entry, edit them and delete them. The screens are the same as before.
4. In Docker Desktop, stop the API container and press "Reload" in the browser: the list shows an error. Start the container and press "Try again": the list returns.
5. Run the stop command, and then the start command again. Your products are still there.
6. Start the API in Visual Studio and the web app with `npm start`. They still work on 5080 and 5173.
7. On the pull request, see the three checks, and the time of `e2e`.

Checked on 2026-12-28 in the cloud session, on Linux (Docker 29.10.2, Compose 5.8.1; Windows not checked). It was a trial with empty test containers, not with Convra:
- With optional services (Compose "profiles"), a plain `docker compose up -d --wait` started only the database. With the option, the step before the API ran first and the command ended without an error, also the second time.
- When that step failed, the command ended with an error and the API didn't start.
- A plain `docker compose down` ended without an error, but left the optional services running.
- Microsoft's image for .NET 10 web apps and the standard `nginx` image don't set a non-root user by themselves, so AC3 needs an explicit choice.

The rest comes from reading the code and the earlier stories. No Convra image has been built yet.
