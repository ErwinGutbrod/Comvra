# Frontend

The Convra web app: React, Vite and TypeScript, with its tests. API code belongs in `backend/`.

## Requirements

Node 22.22.2 or later in 22, 24.15 or later in 24, or 26 or later. For a new installation, use Node 26.

## Commands

Run them from the `frontend/` folder.

| Task                                                         | Command            |
| ------------------------------------------------------------ | ------------------ |
| Install, once after cloning and when dependencies change     | `npm ci`           |
| Start                                                        | `npm start`        |
| Build into `dist/`                                           | `npm run build`    |
| Test                                                         | `npm test`         |
| Test with coverage; the full report is `coverage/index.html` | `npm run coverage` |
| Check lint and format                                        | `npm run check`    |
| Fix lint and format                                          | `npm run fix`      |

The app opens at `http://localhost:5173`. The start command doesn't open a browser. If the port is in use, it stops with an error.

If PowerShell blocks `npm`, use `npm.cmd` instead, for example `npm.cmd start`.

## API status

The page shows whether the API is working:

- **Checking:** waiting for the answer, for up to 5 seconds.
- **Healthy:** the API answered that it is healthy.
- **Unhealthy:** the API answered with any other status.
- **Unavailable:** no valid answer arrived within 5 seconds, for example because the API is stopped.

The API and its database must be running to see "Healthy"; see [backend/README.md](../backend/README.md). Reload the page to check again.

## Settings

| Variable  | Default                 | Rules                                                                                                                                                                                                                                                                                                        |
| --------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `API_URL` | `http://localhost:5080` | Read when the app starts. The environment has priority over `frontend/.env.local`, which has priority over the default. A value that is empty, or isn't a valid `http://` or `https://` address, stops the start command with an error that names `API_URL`. An empty value never falls back to the default. |

To change it, run `cp .env.example .env.local`, which works in PowerShell and Linux, edit the copy and restart the app.

The browser calls `/api/...` on the app's own address, and the development server removes `/api` and forwards the rest to `API_URL`. The built files need a server with the same rule, which CVRA-22 adds.

Never put secrets in variables that start with `VITE_`: Vite copies them into the public JavaScript.
